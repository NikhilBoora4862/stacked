import { withoutStrays } from "./backup";
import type { DataKey } from "./crypto";
import type { StackedDB, SyncRow, SyncState } from "./db";
import {
  jsonOf,
  keyOf,
  readRecords,
  splitKey,
  type SyncRecord,
  syncedTables,
  writeRecords,
} from "./sync-records";

/*
 * Sync's side of the database on this device: what's been edited, what has
 * arrived, and how far it's got.
 *
 * Edits are found, not reported: what's stored is compared with how sync last
 * saw it (SyncRow). So nothing that saves data has to know about sync, and
 * no edit can be missed because something forgot to mention it.
 *
 * Every function here is one transaction. If it stops halfway, the browser
 * undoes all of it.
 */

/** A record that arrived, with when it was edited. */
export interface Change extends SyncRecord {
  updatedAt: number;
}

/** What to do when this device and the account both have data. */
export type Choice = "merge" | "device" | "account";

/** Everything in the account, read before anything here is touched. */
export interface Download {
  changes: Change[];
  cursor: number;
  unreadable: number;
}

/** An account, and which encrypted copy of its data. */
export type Account = Pick<SyncState, "userId" | "keyId">;

/** The data key, and which copy it opens. */
export interface HeldKey extends Account {
  dataKey: DataKey;
}

const STATE = "sync";

/** Sync's place moved while a sync was running: signed out, or started over. */
export class StoppedError extends Error {}

/** What's on this device isn't what the person was shown when they chose. */
export class ChangedError extends Error {}

const stateTables = (db: StackedDB) => [db.syncRows, db.syncState];

/** The same account and data key as when the work began, or it's thrown away. */
async function stillOn(db: StackedDB, { userId, keyId }: Account): Promise<SyncState> {
  const state = await db.syncState.get(STATE);
  if (state?.userId !== userId || state.keyId !== keyId) throw new StoppedError();
  return state;
}

/** Records by name, as text that can be compared. */
export type Contents = Map<string, string | null>;
export const contentsOf = (records: SyncRecord[]): Contents =>
  new Map(records.map((r) => [keyOf(r), jsonOf(r)]));

/** undefined when this device doesn't sync. */
export const readState = (db: StackedDB): Promise<SyncState | undefined> => db.syncState.get(STATE);

/** After what it replaces, even if this device's clock is behind. */
const stamp = (now: number, previous = 0) => Math.max(now, previous + 1);

/**
 * Notes every edit since the last time, with the time of now. Returns how
 * many there were. Run it soon after each edit, online or not: the time it
 * notes decides which device's edit wins.
 */
export async function noteEdits(db: StackedDB, now: number): Promise<number> {
  return db.transaction("rw", [...syncedTables(db), ...stateTables(db)], async () =>
    (await db.syncState.get(STATE)) ? compareAll(db, now) : 0,
  );
}

async function compareAll(db: StackedDB, now: number): Promise<number> {
  const [records, known] = await Promise.all([readRecords(db), db.syncRows.toArray()]);
  const stored = contentsOf(records);
  const edits: SyncRow[] = [];
  for (const { key, json: before, updatedAt } of known) {
    const json = stored.get(key) ?? null;
    stored.delete(key);
    if (json !== before) edits.push({ key, json, updatedAt: stamp(now, updatedAt), dirty: 1 });
  }
  for (const [key, json] of stored) edits.push({ key, json, updatedAt: stamp(now), dirty: 1 });
  await db.syncRows.bulkPut(edits);
  return edits.length;
}

/**
 * Saves what arrived, and how far that gets this device, together. The later
 * edit of a record wins; if they're equal the server's copy does, so every
 * device ends up with the same one.
 */
export async function applyChanges(
  db: StackedDB,
  started: Account,
  { changes, cursor, unreadable }: Download,
  now: number,
): Promise<void> {
  await db.transaction("rw", [...syncedTables(db), ...stateTables(db)], async () => {
    const state = await stillOn(db, started);
    // Something typed a moment ago counts too, so note it first.
    await compareAll(db, now);
    const known = await db.syncRows.bulkGet(changes.map(keyOf));
    const newer = changes
      .map((change, i) => ({ change, mine: known[i], json: jsonOf(change) }))
      .filter(({ change, mine }) => !mine || change.updatedAt >= mine.updatedAt);
    await writeRecords(
      db,
      newer.filter(({ mine, json }) => json !== (mine?.json ?? null)).map(({ change }) => change),
    );
    await db.syncRows.bulkPut(
      newer.map(({ change, json }) => ({
        key: keyOf(change),
        json,
        updatedAt: change.updatedAt,
        dirty: 0,
      })),
    );
    await db.syncState.put({ ...state, cursor, unreadable: state.unreadable + unreadable });
  });
}

/**
 * A payment can outlive its plan: the plan deleted on one device, the
 * payment marked paid on another. Nothing shows it, so it goes, here and then
 * everywhere. Only once everything has arrived, and never while something
 * couldn't be read: that could be the plan it belongs to.
 *
 * Only for a plan known to have been deleted, or to have fewer payments now.
 * One that's merely missing proves nothing, and a server that kept a plan
 * back could use it to have its payments deleted on every device.
 */
export async function dropStrays(db: StackedDB): Promise<void> {
  await db.transaction("rw", [db.plans, db.paymentStatuses, db.extraPayments, ...stateTables(db)], async () => {
    if ((await db.syncState.get(STATE))?.unreadable !== 0) return;
    const [plans, statuses, extras] = await Promise.all([
      db.plans.toArray(),
      db.paymentStatuses.toArray(),
      db.extraPayments.toArray(),
    ]);
    const kept = withoutStrays(plans, statuses, extras);
    const keep = new Set<object>([...kept.paymentStatuses, ...kept.extraPayments]);
    const [lostStatuses, lostExtras] = [
      statuses.filter((row) => !keep.has(row)),
      extras.filter((row) => !keep.has(row)),
    ];
    const ids = [...new Set([...lostStatuses, ...lostExtras].map((row) => row.planId))];
    const known = await db.syncRows.bulkGet(ids.map((id) => keyOf({ type: "plan", id })));
    const here = new Set(plans.map((p) => p.id));
    const sure = new Set(ids.filter((id, i) => here.has(id) || known[i]?.json === null));
    await db.paymentStatuses.bulkDelete(
      lostStatuses.filter((s) => sure.has(s.planId)).map((s) => [s.planId, s.index]),
    );
    await db.extraPayments.bulkDelete(lostExtras.filter((e) => sure.has(e.planId)).map((e) => e.id));
  });
}

/** What the server doesn't have yet, plans first. */
export async function unsent(db: StackedDB): Promise<SyncRow[]> {
  const rows = await db.syncRows.where("dirty").equals(1).toArray();
  const isPlan = (row: SyncRow) => splitKey(row.key).type === "plan";
  return [...rows.filter(isPlan), ...rows.filter((row) => !isPlan(row))];
}

/** The server has these now, unless they've been edited again since. */
export async function markSent(db: StackedDB, started: Account, sent: SyncRow[]): Promise<void> {
  await db.transaction("rw", stateTables(db), async () => {
    await stillOn(db, started);
    const rows = await db.syncRows.bulkGet(sent.map((r) => r.key));
    await db.syncRows.bulkPut(
      rows.flatMap((row, i) =>
        row && row.updatedAt === sent[i].updatedAt ? [{ ...row, dirty: 0 as const }] : [],
      ),
    );
  });
}

export async function markSynced(db: StackedDB, started: Account, now: number): Promise<void> {
  await db.transaction("rw", db.syncState, async () => {
    await db.syncState.put({ ...(await stillOn(db, started)), syncedAt: now });
  });
}

// ---------------------------------------------------------------------------
// Starting and stopping
// ---------------------------------------------------------------------------

/**
 * Joins this device to an account. `choice` matters when both have data:
 *
 *   merge     everything from both. Where the same record differs, the account's.
 *   device    the account becomes what's on this device.
 *   account   this device becomes what's in the account.
 *
 * `shown` is what was on this device when they were asked. If something has
 * been added or changed since (another tab, say), nothing happens and it
 * throws a ChangedError: they chose without knowing about it.
 *
 * Imported transactions aren't part of either, and aren't touched.
 */
export async function startSync(
  db: StackedDB,
  { userId, keyId }: Account,
  { changes, cursor, unreadable }: Download,
  choice: Choice,
  now: number,
  shown?: Contents,
): Promise<void> {
  await db.transaction("rw", [...syncedTables(db), ...stateTables(db)], async () => {
    const mine = contentsOf(await readRecords(db));
    if (shown && !(mine.size === shown.size && [...mine].every(([key, json]) => shown.get(key) === json))) {
      throw new ChangedError();
    }
    const theirs = new Map(changes.map((c) => [keyOf(c), c]));
    const rows: SyncRow[] = [];
    const writes: SyncRecord[] = [];

    for (const key of new Set([...mine.keys(), ...theirs.keys()])) {
      const change = theirs.get(key);
      const here = mine.get(key) ?? null;
      const there = change ? jsonOf(change) : null;
      const json = choice === "account" ? there : choice === "device" ? here : (there ?? here);

      if (json !== here) writes.push({ ...splitKey(key), row: json === null ? null : change!.row });
      if (json === there) {
        if (change) rows.push({ key, json, updatedAt: change.updatedAt, dirty: 0 });
      } else {
        rows.push({ key, json, updatedAt: stamp(now, change?.updatedAt), dirty: 1 });
      }
    }

    await writeRecords(db, writes);
    await db.syncRows.clear();
    await db.syncRows.bulkPut(rows);
    await db.syncState.put({ id: STATE, userId, keyId, cursor, unreadable, syncedAt: null });
  });
}

/** Keeps the data key on this device, for the copy it opens and no other. */
export async function rememberKey(db: StackedDB, held: HeldKey): Promise<void> {
  await db.transaction("rw", db.syncState, async () => {
    await db.syncState.put({ ...(await stillOn(db, held)), dataKey: held.dataKey });
  });
}

export async function forgetKey(db: StackedDB): Promise<void> {
  await db.transaction("rw", db.syncState, async () => {
    const state = await db.syncState.get(STATE);
    if (!state?.dataKey) return;
    delete state.dataKey;
    await db.syncState.put(state);
  });
}

/** Reads the account from the start next time, in case this version can read more of it. */
export async function readAgain(db: StackedDB): Promise<void> {
  await db.transaction("rw", db.syncState, async () => {
    const state = await db.syncState.get(STATE);
    if (state && state.unreadable > 0) await db.syncState.put({ ...state, cursor: 0, unreadable: 0 });
  });
}

/** This device stops syncing. Everything on it stays. */
export async function stopSync(db: StackedDB): Promise<void> {
  await db.transaction("rw", stateTables(db), async () => {
    await db.syncRows.clear();
    await db.syncState.clear();
  });
}
