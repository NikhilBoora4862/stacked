import { type DataKey, openRecord, recordId, sealRecord, type SealedRecord } from "./crypto";
import type { StackedDB, SyncRow } from "./db";
import {
  type Account,
  applyChanges,
  type Change,
  type Download,
  dropStrays,
  type HeldKey,
  markSent,
  markSynced,
  noteEdits,
  readState,
  StoppedError,
  unsent,
} from "./sync-local";
import { keyOf, readRecord, splitKey, toSend } from "./sync-records";

/*
 * Sync: read what's new in the account, send what's new here. It keeps going
 * where it left off, so it can stop at any point (a lost connection, a closed
 * tab) and nothing is lost or doubled:
 *
 *   reading   each page is saved together with how far it got
 *   sending   a record counts as unsent until the server has answered, and
 *             sending the same one again changes nothing there
 */

/** A record as the server holds it. */
export interface RemoteRecord extends SealedRecord {
  id: string;
  type: string;
  updatedAt: number;
  deleted: boolean;
}

export interface PulledRecord extends RemoteRecord {
  keyId: string;
  /** Its place in the order changes reached the server. */
  seq: number;
}

/** The server, as far as sync cares. The real one is in lib/sync-remote.ts. */
export interface Remote {
  /** Names the account's data key. null: this account doesn't sync (any more). */
  keyId(): Promise<string | null>;
  /** The changes after `cursor`, oldest first, a page at a time. Empty at the end. */
  pull(cursor: number): Promise<PulledRecord[]>;
  push(keyId: string, records: RemoteRecord[]): Promise<void>;
}

export type ProblemKind =
  /** No answer: no connection, or it dropped. */
  | "offline"
  /** The server answered, but can't help right now. */
  | "busy"
  /** The tables aren't there: the SQL in supabase/migrations hasn't been run. */
  | "unavailable"
  | "signed-out"
  /** Sync was started over on another device, or the account is gone. */
  | "key-changed"
  | "full"
  | "failed";

export class SyncProblem extends Error {
  constructor(
    readonly kind: ProblemKind,
    readonly code?: string,
  ) {
    super(code ? `${kind} (${code})` : kind);
  }
}

/** Records sent in one go, unless they're large. */
const BATCH_RECORDS = 200;
const BATCH_CHARACTERS = 300_000;

export interface SyncContext {
  db: StackedDB;
  remote: Remote;
  key: HeldKey;
  now?: () => number;
}

/**
 * One full sync. Throws a SyncProblem; run it again to carry on. Or a
 * StoppedError, if this device doesn't sync with that key (any more).
 */
export async function sync({ db, remote, key: held, now = Date.now }: SyncContext): Promise<void> {
  // First, and without a connection too: the time noted here decides which
  // device's edit wins.
  await noteEdits(db, now());
  const state = await readState(db);
  // Set up again in another tab, and this one still has the old key: nothing
  // may be sent with it, or no device could read it.
  if (state?.userId !== held.userId || state.keyId !== held.keyId) throw new StoppedError();
  const key = held.dataKey;
  // And is that still the copy the account has?
  if ((await remote.keyId()) !== state.keyId) throw new SyncProblem("key-changed");

  // Reads again after sending, for anything another device sent meanwhile.
  do {
    await receive();
    await dropStrays(db);
    await noteEdits(db, now());
  } while (await send());
  await markSynced(db, held, now());

  async function receive() {
    for await (const page of pages(remote, key, held, (await readState(db))?.cursor ?? 0)) {
      await applyChanges(db, held, page, now());
    }
  }

  async function send(): Promise<boolean> {
    const rows = await unsent(db);
    for (const batch of batches(rows)) {
      await remote.push(held.keyId, await Promise.all(batch.map((row) => seal(key, held, row))));
      await markSent(db, held, batch);
    }
    return rows.length > 0;
  }
}

/** Everything in the account, without touching anything here. */
export async function download(
  remote: Remote,
  key: DataKey,
  account: Account,
): Promise<Download> {
  const latest = new Map<string, Change>();
  const all: Download = { changes: [], cursor: 0, unreadable: 0 };
  for await (const page of pages(remote, key, account, 0)) {
    // One edited while this was reading comes round again, newer.
    for (const change of page.changes) latest.set(keyOf(change), change);
    all.cursor = page.cursor;
    all.unreadable += page.unreadable;
  }
  return { ...all, changes: [...latest.values()] };
}

async function* pages(
  remote: Remote,
  key: DataKey,
  account: Account,
  cursor: number,
): AsyncGenerator<Download> {
  for (;;) {
    const records = await remote.pull(cursor);
    if (records.length === 0) return;
    const next = records[records.length - 1].seq;
    // A server that doesn't move on would keep this going for ever.
    if (!(next > cursor)) throw new SyncProblem("failed", "cursor");
    // The copy was started over while this was reading it.
    if (records.some((r) => r.keyId !== account.keyId)) throw new SyncProblem("key-changed");
    cursor = next;
    const opened = await Promise.all(records.map((record) => open(key, account, record)));
    const changes = opened.filter((change) => change !== undefined);
    yield { changes, cursor, unreadable: opened.length - changes.length };
  }
}

/** undefined if it was changed on the way, or this version can't use it. */
async function open(key: DataKey, { userId }: Account, record: PulledRecord): Promise<Change | undefined> {
  const { type, id, updatedAt, deleted } = record;
  const value = await openRecord(key, { userId, type, id, updatedAt, deleted }, record);
  const found = readRecord(type, value);
  if (!found || (found.row === null) !== deleted) return undefined;
  return { ...found, updatedAt };
}

async function seal(key: DataKey, { userId }: Account, row: SyncRow): Promise<RemoteRecord> {
  const { type, id: localId } = splitKey(row.key);
  const label = {
    type,
    id: await recordId(key, type, localId),
    updatedAt: row.updatedAt,
    deleted: row.json === null,
  };
  return { ...label, ...(await sealRecord(key, { userId, ...label }, toSend(row.key, row.json))) };
}

function* batches(rows: SyncRow[]): Generator<SyncRow[]> {
  let batch: SyncRow[] = [];
  let size = 0;
  for (const row of rows) {
    const length = row.json?.length ?? 0;
    if (batch.length === BATCH_RECORDS || (batch.length > 0 && size + length > BATCH_CHARACTERS)) {
      yield batch;
      batch = [];
      size = 0;
    }
    batch.push(row);
    size += length;
  }
  if (batch.length > 0) yield batch;
}
