import { readKeys, type SyncKeys } from "./crypto";
import type { supabase } from "./supabase";
import { type ProblemKind, type PulledRecord, type Remote, type RemoteRecord, SyncProblem } from "./sync-engine";

/*
 * The server, through Supabase. Everything here is already encrypted
 * (lib/crypto.ts). Row Level Security decides what a signed-in user can
 * reach (supabase/migrations); asking only for their own rows is so a
 * mistake shows up as nothing, not as someone else's.
 */

type Client = Awaited<ReturnType<typeof supabase>>;

const PAGE = 500;
/** A connection that's dropped without saying so. */
const TIMEOUT = 20_000;

const RECORD_COLUMNS = "id, key_id, type, updated_at, deleted, iv, data, seq";

interface Answer<T> {
  data: T;
  error: { code?: string } | null;
  status: number;
}

/** What a failed request means, in one word. */
export function problemFrom({ code, status }: { code?: string; status?: number }): SyncProblem {
  const kind = ((): ProblemKind => {
    if (!status) return "offline";
    // The tables or the function don't exist, or aren't open to signed-in
    // people: the SQL hasn't been run, or not all of it.
    if (code === "PGRST205" || code === "PGRST202" || code === "42P01") return "unavailable";
    if (status === 401) return "signed-out";
    if (code === "42501") return "unavailable";
    // The keys these records belong to are gone, or so is the account.
    if (code === "23503") return "key-changed";
    if (code === "54000") return "full";
    if (status === 402 || status === 408 || status === 429 || status >= 500) return "busy";
    return "failed";
  })();
  return new SyncProblem(kind, code || (status ? String(status) : undefined));
}

export interface AccountRemote extends Remote {
  /** The wrapped keys, or null if sync isn't set up for this account. */
  keys(): Promise<SyncKeys | null>;
  /** False if another device got there first. */
  addKeys(keys: SyncKeys): Promise<boolean>;
  /** Replaces one of the two wrapped copies. */
  updateKeys(keys: SyncKeys, copy: "passphrase" | "recovery"): Promise<void>;
  /** Deletes the encrypted copy: these keys and every record with them. */
  removeKeys(keyId: string): Promise<void>;
  /** Deletes the account and everything in it. */
  deleteAccount(): Promise<void>;
}

export function connect(client: Client, userId: string): AccountRemote {
  /** One request, as this account and nobody else. */
  async function ask<T>(request: (signal: AbortSignal) => PromiseLike<Answer<T>>): Promise<T> {
    const session = await client.auth.getSession();
    if (session.error) {
      // Offline with an expired token: it couldn't be renewed, that's all.
      const offline = session.error.name === "AuthRetryableFetchError";
      throw new SyncProblem(offline ? "offline" : "signed-out");
    }
    if (session.data.session?.user.id !== userId) throw new SyncProblem("signed-out");
    const { data, error, status } = await request(AbortSignal.timeout(TIMEOUT));
    if (error) throw problemFrom({ code: error.code, status });
    return data;
  }

  return {
    async keyId() {
      const rows = await ask((signal) =>
        client.from("sync_keys").select("key_id").eq("user_id", userId).abortSignal(signal).retry(false),
      );
      return rows?.[0]?.key_id ?? null;
    },

    async keys() {
      const rows = await ask((signal) =>
        client.from("sync_keys").select("*").eq("user_id", userId).abortSignal(signal).retry(false),
      );
      if (!rows?.length) return null;
      const keys = readKeys(keysFromRow(rows[0]));
      // Set up by a newer Stacked, or damaged. Either way, not ours to replace.
      if (!keys) throw new SyncProblem("failed", "keys");
      return keys;
    },

    async addKeys(keys) {
      try {
        await ask((signal) =>
          client
            .from("sync_keys")
            .insert({
              user_id: userId,
              key_id: keys.keyId,
              version: keys.version,
              ...passphraseColumns(keys),
              ...recoveryColumns(keys),
            })
            .abortSignal(signal),
        );
        return true;
      } catch (error) {
        if (!(error instanceof SyncProblem) || error.code !== "23505") throw error;
        // There are keys already. Ours, if the answer to an earlier try got lost.
        return (await this.keyId()) === keys.keyId;
      }
    },

    async updateKeys(keys, copy) {
      const rows = await ask((signal) =>
        client
          .from("sync_keys")
          .update(copy === "passphrase" ? passphraseColumns(keys) : recoveryColumns(keys))
          .eq("user_id", userId)
          // Never over another data key: that would lock everyone out of it.
          .eq("key_id", keys.keyId)
          .select("key_id")
          .abortSignal(signal),
      );
      if (!rows?.length) throw new SyncProblem("key-changed");
    },

    async removeKeys(keyId) {
      await ask((signal) =>
        client.from("sync_keys").delete().eq("user_id", userId).eq("key_id", keyId).abortSignal(signal),
      );
    },

    async deleteAccount() {
      await ask((signal) => client.rpc("delete_my_account").abortSignal(signal));
    },

    async pull(cursor) {
      const rows = await ask((signal) =>
        client
          .from("sync_records")
          .select(RECORD_COLUMNS)
          .eq("user_id", userId)
          .gt("seq", cursor)
          .order("seq")
          .limit(PAGE)
          .abortSignal(signal)
          .retry(false),
      );
      return (rows ?? []).map(
        (row): PulledRecord => ({
          id: row.id,
          keyId: row.key_id,
          type: row.type,
          updatedAt: row.updated_at,
          deleted: row.deleted,
          iv: row.iv,
          data: row.data,
          seq: row.seq,
        }),
      );
    },

    async push(keyId, records) {
      await ask((signal) =>
        client
          .from("sync_records")
          .upsert(
            records.map((r: RemoteRecord) => ({
              user_id: userId,
              id: r.id,
              key_id: keyId,
              type: r.type,
              updated_at: r.updatedAt,
              deleted: r.deleted,
              iv: r.iv,
              data: r.data,
            })),
            { onConflict: "user_id,id" },
          )
          .abortSignal(signal),
      );
    },
  };
}

// The wrapped keys, as the table's columns and back.

const passphraseColumns = ({ passphrase }: SyncKeys) => ({
  passphrase_salt: passphrase.salt,
  passphrase_iterations: passphrase.iterations,
  passphrase_iv: passphrase.iv,
  passphrase_wrapped_key: passphrase.key,
});

const recoveryColumns = ({ recovery }: SyncKeys) => ({
  recovery_salt: recovery.salt,
  recovery_iv: recovery.iv,
  recovery_wrapped_key: recovery.key,
});

const keysFromRow = (row: Record<string, unknown>) => ({
  version: row.version,
  keyId: row.key_id,
  passphrase: {
    salt: row.passphrase_salt,
    iterations: row.passphrase_iterations,
    iv: row.passphrase_iv,
    key: row.passphrase_wrapped_key,
  },
  recovery: { salt: row.recovery_salt, iv: row.recovery_iv, key: row.recovery_wrapped_key },
});
