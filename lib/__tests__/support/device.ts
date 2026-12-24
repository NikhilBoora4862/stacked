import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SESSION_KEY } from "@/lib/session-key";
import { createKeys, type DataKey, type SyncKeys } from "@/lib/crypto";
import { StackedDB } from "@/lib/db";
import { readAllData } from "@/lib/repo";
import { download, sync } from "@/lib/sync-engine";
import { type Choice, noteEdits, startSync } from "@/lib/sync-local";
import { type AccountRemote, connect } from "@/lib/sync-remote";
import type { SyncDb } from "./sync-db";
import { type RestAnswer, restServer, tokenFor } from "./sync-server";

/*
 * A device in a test: its own database, its own clock, its own connection,
 * and the app's own sync code. The connection can be told to fail.
 */

/** "lost": never arrives. "unanswered": the server does it, but the answer is lost. */
export type Fault = "ok" | "lost" | "unanswered" | "paused" | ((answer: RestAnswer) => RestAnswer);

export interface Sent {
  method: string;
  url: string;
  body: string;
}

let count = 0;
export const openDevices: Device[] = [];

export class Device {
  readonly db: StackedDB;
  readonly client: SupabaseClient;
  readonly remote: AccountRemote;
  readonly sent: Sent[] = [];
  /** Decides each request's fate, in order. */
  fault: (request: Sent, index: number) => Fault | Promise<Fault> = () => "ok";
  /** How far this device's clock is off, in milliseconds. */
  clockOff = 0;
  key!: DataKey;
  keyId = "";
  /** What went wrong in the stand-in server, if anything did. */
  broken: unknown;

  constructor(
    server: SyncDb,
    readonly userId: string,
    readonly name = `device-${count}`,
    readonly clock: () => number = Date.now,
  ) {
    this.db = new StackedDB(`sync-test-${count++}-${name}`);
    const saved = new Map([
      [
        SESSION_KEY,
        JSON.stringify({
          access_token: tokenFor(userId),
          refresh_token: "refresh",
          token_type: "bearer",
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: { id: userId, email: "someone@example.com", app_metadata: {}, user_metadata: {}, aud: "authenticated", created_at: "" },
        }),
      ],
    ]);
    this.client = createClient("https://project.supabase.co", "sb_publishable_test", {
      auth: {
        storageKey: SESSION_KEY,
        autoRefreshToken: false,
        storage: {
          getItem: (k) => saved.get(k) ?? null,
          setItem: (k, v) => void saved.set(k, v),
          removeItem: (k) => void saved.delete(k),
        },
      },
      global: {
        fetch: async (input, init) => {
          const url = new URL(String(input));
          const sent = { method: init?.method ?? "GET", url: String(url), body: String(init?.body ?? "") };
          this.sent.push(sent);
          const fault = await this.fault(sent, this.sent.length - 1);
          if (fault === "lost") throw new TypeError("Failed to fetch");
          if (fault === "paused") return new Response("Project paused", { status: 540 });
          const answer = await restServer(server, {
            method: sent.method,
            url,
            headers: new Headers(init?.headers),
            body: sent.body,
          }).catch((error: unknown) => {
            // The stand-in's own mistake: not a lost connection, so say so.
            this.broken = error;
            throw error;
          });
          if (fault === "unanswered") throw new TypeError("Failed to fetch");
          const { status, body } = typeof fault === "function" ? fault(answer) : answer;
          return new Response(status === 204 ? null : body, { status });
        },
      },
    });
    this.remote = connect(this.client, userId);
    openDevices.push(this);
  }

  /** Has `work` happen just before the first request like that reaches the server. */
  interrupt(like: (request: Sent) => boolean, work: () => Promise<void>) {
    this.fault = async (request): Promise<Fault> => {
      if (like(request)) {
        this.fault = () => "ok";
        await work();
      }
      return "ok";
    };
  }

  now = () => this.clock() + this.clockOff;

  /** Sets up sync for the account from this device, as its first one. */
  async setUp(passphrase = "orbit lantern pickle granite"): Promise<{ keys: SyncKeys; recoveryKey: string }> {
    const { keys, dataKey, recoveryKey } = await createKeys(this.userId, passphrase);
    if (!(await this.remote.addKeys(keys))) throw new Error("keys were there already");
    this.key = dataKey;
    this.keyId = keys.keyId;
    await startSync(this.db, { userId: this.userId, keyId: keys.keyId }, { changes: [], cursor: 0, unreadable: 0 }, "merge", this.now());
    return { keys, recoveryKey };
  }

  /** Joins an account that already syncs, with `key` as if it was just unlocked. */
  async join(key: DataKey, choice: Choice = "merge") {
    this.key = key;
    this.keyId = (await this.remote.keyId())!;
    const account = { userId: this.userId, keyId: this.keyId };
    await startSync(this.db, account, await download(this.remote, key, account), choice, this.now());
  }

  /** What the app does a moment after an edit, connected or not. */
  edited = () => noteEdits(this.db, this.now());

  /** The key it holds, as the app keeps it. */
  held = () => ({ userId: this.userId, keyId: this.keyId, dataKey: this.key });

  sync = () => sync({ db: this.db, remote: this.remote, key: this.held(), now: this.now });

  /** Everything a person would see, in a fixed order. */
  async data() {
    const { plans, paymentStatuses, extraPayments, paySchedule, subscriptions, debts, bills } =
      await readAllData(this.db);
    const sorted = <T,>(rows: T[] = []) => rows.map((r) => [JSON.stringify(sortKeys(r)), r] as const).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((x) => x[1]);
    return {
      plans: sorted(plans),
      paymentStatuses: sorted(paymentStatuses),
      extraPayments: sorted(extraPayments),
      paySchedule,
      subscriptions: sorted(subscriptions),
      debts: sorted(debts),
      bills: sorted(bills),
    };
  }
}

const sortKeys = (v: unknown): unknown =>
  typeof v === "object" && v !== null && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
    : v;

export async function closeDevices() {
  const devices = openDevices.splice(0);
  for (const { db } of devices) await db.delete();
  for (const { broken } of devices) if (broken) throw broken;
}
