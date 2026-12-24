import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createKeys, type DataKey } from "@/lib/crypto";
import { StackedDB } from "@/lib/db";
import * as repo from "@/lib/repo";
import { type ProblemKind, type PulledRecord, type Remote, type RemoteRecord, SyncProblem } from "@/lib/sync-engine";
import { noteEdits, readState, rememberKey, startSync, stopSync, unsent } from "@/lib/sync-local";
import { NOTE_DELAY, RETRY_DELAYS, SYNC_DELAY, SyncRunner, WAKE_GAP } from "@/lib/sync-runner";
import type { SyncStatus } from "@/lib/sync-text";
import type { Bill } from "@/lib/types";

/* When to sync, with a pretend clock and a server that's a list. */

const ME = "user-1";
const bill = (id: string): Bill => ({
  id,
  name: id,
  amountCents: 1000,
  frequency: "monthly",
  dueDate: "2026-12-31",
  category: "utilities",
  createdAt: "2026-12-20T12:00:00.000Z",
});

/** Encrypts and stores like the real one, minus the network and the database. */
class List implements Remote {
  current: string | null = "key-1";
  rows: PulledRecord[] = [];
  /** What the next requests run into. */
  problem: ProblemKind | null = null;
  syncs = 0;
  private seq = 0;
  private check() {
    if (this.problem) throw new SyncProblem(this.problem);
  }
  async keyId() {
    this.syncs++;
    this.check();
    return this.current;
  }
  async pull(cursor: number) {
    this.check();
    return this.rows.filter((r) => r.seq > cursor);
  }
  async push(keyId: string, records: RemoteRecord[]) {
    this.check();
    for (const r of records) {
      this.rows = this.rows.filter((x) => x.id !== r.id);
      this.rows.push({ ...r, keyId, seq: ++this.seq });
    }
  }
}

let n = 0;
let db: StackedDB;
let server: List;
let dataKey: DataKey;
const held = (keyId = "key-1") => ({ userId: ME, keyId, dataKey });
let who: string | null;
let paused: boolean;
let visible: boolean;
let marked: boolean | null;
let said: SyncStatus[];
const last = () => said.at(-1)!;

beforeAll(async () => {
  ({ dataKey } = await createKeys(ME, "orbit lantern pickle granite"));
});

beforeEach(() => {
  // Only the timers and the clock: IndexedDB keeps running for real.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"], now: Date.UTC(2026, 11, 24, 12) });
  db = new StackedDB(`runner-${n++}`);
  server = new List();
  [who, paused, visible, marked, said] = [ME, false, true, null, []];
});
afterEach(async () => {
  vi.useRealTimers();
  db.close();
  await Dexie.delete(db.name);
});

const open = () =>
  new SyncRunner({
    db,
    userId: () => who,
    connect: async () => server,
    paused: () => paused,
    visible: () => visible,
    alone: (work) => work(),
    publish: (status) => said.push(status),
    mark: (syncs) => (marked = syncs),
  });

/** Lets everything that's ready happen, until it's been quiet for a while. */
const settle = async () => {
  let seen = said.length;
  for (let quiet = 0; quiet < 60; quiet++) {
    await new Promise((r) => setImmediate(r));
    const status = said.at(-1);
    if (said.length !== seen || (status?.phase === "on" && status.syncing)) quiet = 0;
    seen = said.length;
  }
};
const pass = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
  await settle();
};

/** Long enough for an edit to be noted, and then to be sent. */
const editSettles = async () => {
  await pass(NOTE_DELAY + 10);
  await pass(SYNC_DELAY + 10);
};

/** A device that syncs, with its key remembered, and one bill already sent. */
async function syncing(remember = true) {
  await repo.putBill(bill("first"), db);
  await startSync(db, { userId: ME, keyId: "key-1" }, { changes: [], cursor: 0, unreadable: 0 }, "merge", Date.now());
  if (remember) await rememberKey(db, held());
  const runner = open();
  await runner.load();
  await runner.syncNow();
  server.syncs = 0;
  return runner;
}

describe("where a device stands", () => {
  it("off without an account, and nothing is asked of the server", async () => {
    who = null;
    const runner = open();
    await runner.load();
    await runner.syncNow();
    expect(last()).toEqual({ phase: "off", problem: null });
    expect(marked).toBe(false);
    expect(server.syncs).toBe(0);
  });

  it("off when signed in but not set up here", async () => {
    await open().load();
    expect(last()).toEqual({ phase: "off", problem: null });
  });

  it("on at once with a remembered key", async () => {
    await syncing();
    expect(last()).toEqual({ phase: "on", syncing: false, problem: null, syncedAt: Date.now(), unreadable: false });
    expect(marked).toBe(true);
    expect(server.rows).toHaveLength(1);
  });

  it("locked without one, until it's unlocked", async () => {
    const runner = await syncing(false);
    expect(last()).toEqual({ phase: "locked" });
    expect(server.rows).toHaveLength(0);
    await runner.unlocked(held(), false);
    expect(last()).toMatchObject({ phase: "on", problem: null });
    expect(server.rows).toHaveLength(1);
    // Not remembered: opening the app again asks again.
    expect((await readState(db))?.dataKey).toBeUndefined();
    await open().load();
    expect(last()).toEqual({ phase: "locked" });
    // Remembered: it doesn't.
    await runner.unlocked(held(), true);
    await open().load();
    expect(last()).toMatchObject({ phase: "on" });
  });

  it("signing out forgets the key, here and in storage, and stops syncing", async () => {
    const runner = await syncing();
    who = null;
    await runner.load();
    expect(last()).toEqual({ phase: "off", problem: null });
    expect((await readState(db))?.dataKey).toBeUndefined();
    // It still knows this device syncs, for when they sign in again.
    expect(marked).toBe(true);
    await repo.putBill(bill("offline"), db);
    runner.edited();
    await editSettles();
    expect(server.syncs).toBe(0);
    // Its time was noted all the same.
    expect((await unsent(db)).map((r) => r.key)).toEqual(["bill:offline"]);
    who = ME;
    await runner.load();
    expect(last()).toEqual({ phase: "locked" });
  });

  it("someone else signing in doesn't get this person's key", async () => {
    const runner = await syncing();
    who = "user-2";
    await runner.load();
    // And they're told what's here came from another account.
    expect(last()).toEqual({ phase: "off", problem: null, foreign: true });
    expect((await readState(db))?.dataKey).toBeUndefined();
    await runner.syncNow();
    expect(server.syncs).toBe(0);
  });
});

describe("when it syncs", () => {
  it("a few seconds after the last edit, once", async () => {
    const runner = await syncing();
    await repo.putBill(bill("a"), db);
    runner.edited();
    await pass(NOTE_DELAY + 10);
    await pass(SYNC_DELAY - 500);
    expect(server.syncs).toBe(0);
    await repo.putBill(bill("b"), db);
    runner.edited();
    await pass(NOTE_DELAY + 10);
    await pass(SYNC_DELAY - 500);
    expect(server.syncs).toBe(0);
    await pass(600);
    expect(server.syncs).toBe(1);
    expect(server.rows).toHaveLength(3);
  });

  it("not after what sync itself saved, or a save that changed nothing", async () => {
    const runner = await syncing();
    await repo.putBill(bill("first"), db);
    runner.edited();
    await editSettles();
    expect(server.syncs).toBe(0);
  });

  it("notes when an edit was made even while locked", async () => {
    const runner = await syncing(false);
    await noteEdits(db, Date.now());
    await repo.putBill(bill("a"), db);
    const at = Date.now();
    runner.edited();
    await pass(NOTE_DELAY + 10);
    await pass(60_000);
    expect((await db.syncRows.get("bill:a"))!.updatedAt - at).toBeLessThan(NOTE_DELAY + 100);
    expect(server.syncs).toBe(0);
  });

  it("on coming back to the page, but not over and over", async () => {
    const runner = await syncing();
    runner.woke();
    await settle();
    expect(server.syncs).toBe(0);
    await pass(WAKE_GAP);
    runner.woke();
    await settle();
    expect(server.syncs).toBe(1);
  });

  it("straight away when the page is about to go and something is waiting", async () => {
    const runner = await syncing();
    await runner.leaving();
    expect(server.syncs).toBe(0);
    await repo.putBill(bill("a"), db);
    runner.edited();
    await runner.leaving();
    expect(server.syncs).toBe(1);
    expect(server.rows).toHaveLength(2);
    await repo.putBill(bill("b"), db);
    runner.edited();
    await pass(NOTE_DELAY + 10);
    await runner.leaving();
    expect(server.rows).toHaveLength(3);
    // Nothing left to go off later.
    server.syncs = 0;
    await pass(SYNC_DELAY * 2);
    expect(server.syncs).toBe(0);
  });

  it("one at a time; asked again meanwhile, it goes round once more", async () => {
    const runner = await syncing();
    await Promise.all([runner.syncNow(), runner.syncNow(), runner.syncNow()]);
    expect(server.syncs).toBeLessThanOrEqual(2);
    expect(last()).toMatchObject({ phase: "on", syncing: false });
  });

  it("not while sample data is on screen", async () => {
    const runner = await syncing();
    paused = true;
    await repo.putBill(bill("a"), db);
    runner.edited();
    await editSettles();
    await runner.syncNow();
    expect(server.syncs).toBe(0);
  });

  it("not in the moment between signing out and this finding out", async () => {
    const runner = await syncing();
    who = null;
    await runner.syncNow();
    who = "user-2";
    await runner.syncNow();
    expect(server.syncs).toBe(0);
  });
});

describe("when something goes wrong", () => {
  it("says so, tries again by itself less and less often, and recovers", async () => {
    const runner = await syncing();
    await repo.putBill(bill("a"), db);
    server.problem = "offline";
    await runner.syncNow();
    expect(last()).toMatchObject({ phase: "on", syncing: false, problem: "offline" });
    for (const [i, delay] of [...RETRY_DELAYS, RETRY_DELAYS.at(-1)!].entries()) {
      server.syncs = 0;
      await pass(delay - 1000);
      expect(server.syncs, `try ${i}`).toBe(0);
      await pass(1001);
      expect(server.syncs, `try ${i}`).toBe(1);
    }
    server.problem = null;
    await pass(RETRY_DELAYS.at(-1)! + 1);
    expect(last()).toMatchObject({ problem: null });
    expect(server.rows).toHaveLength(2);
    server.syncs = 0;
    await pass(RETRY_DELAYS.at(-1)! * 3);
    expect(server.syncs).toBe(0);
  });

  it("a hidden page doesn't keep trying; it does when it's looked at", async () => {
    const runner = await syncing();
    server.problem = "busy";
    await runner.syncNow();
    server.syncs = 0;
    visible = false;
    await pass(RETRY_DELAYS[0] * 20);
    expect(server.syncs).toBe(0);
    server.problem = null;
    visible = true;
    runner.woke();
    await settle();
    expect(last()).toMatchObject({ problem: null });
  });

  it.each(["unavailable", "full", "signed-out"] as const)("%s: trying again by itself wouldn't help", async (kind) => {
    const runner = await syncing();
    server.problem = kind;
    await runner.syncNow();
    expect(last()).toMatchObject({ phase: "on", problem: kind });
    server.syncs = 0;
    await pass(RETRY_DELAYS[0] * 20);
    expect(server.syncs).toBe(0);
  });

  it("started over somewhere else: this device stops, and keeps its data", async () => {
    const runner = await syncing();
    // The old key goes, and every record encrypted with it.
    server.current = "key-2";
    server.rows = [];
    await runner.syncNow();
    expect(last()).toEqual({ phase: "off", problem: "key-changed" });
    expect(marked).toBe(false);
    expect(await readState(db)).toBeUndefined();
    expect(await db.bills.count()).toBe(1);
    // Joining again clears it.
    await startSync(db, { userId: ME, keyId: "key-2" }, { changes: [], cursor: 0, unreadable: 0 }, "merge", Date.now());
    await runner.unlocked(held("key-2"), true);
    expect(last()).toMatchObject({ phase: "on", problem: null });
  });

  it("set up again in another tab: this one asks for the new passphrase, or uses the new key if it was kept", async () => {
    const runner = await syncing();
    server.current = "key-2";
    server.rows = [];
    await startSync(db, { userId: ME, keyId: "key-2" }, { changes: [], cursor: 0, unreadable: 0 }, "merge", Date.now());
    server.syncs = 0;
    await runner.syncNow();
    expect(last()).toEqual({ phase: "locked" });
    expect(server.syncs).toBe(0);
    expect(server.rows).toEqual([]);
    await rememberKey(db, held("key-2"));
    await runner.load();
    expect(last()).toMatchObject({ phase: "on" });
  });

  it("a mistake that isn't the network's doesn't stop the app or repeat at once", async () => {
    const runner = await syncing();
    server.pull = () => Promise.reject(new TypeError("a bug"));
    await runner.syncNow();
    expect(last()).toMatchObject({ phase: "on", syncing: false, problem: "failed" });
  });

  it("stopped while it was running: says it's off, not that something failed", async () => {
    const runner = await syncing();
    const pull = server.pull.bind(server);
    server.pull = async (cursor) => {
      await stopSync(db);
      return pull(cursor);
    };
    await repo.putBill(bill("a"), db);
    await runner.syncNow();
    expect(last()).toEqual({ phase: "off", problem: null });
    expect(await db.bills.count()).toBe(2);
    server.syncs = 0;
    await runner.syncNow();
    await pass(RETRY_DELAYS[0] * 20);
    expect(server.syncs).toBe(0);
  });

  it("records it can't read are tried once more each time the app opens, not on every sync", async () => {
    const runner = await syncing();
    server.rows.push({ id: "00000000-0000-0000-0000-000000000000", keyId: "key-1", type: "goal", updatedAt: 1, deleted: false, iv: "AAAA", data: "AAAA", seq: 99 });
    await runner.syncNow();
    expect(last()).toMatchObject({ unreadable: true });
    const pulls = vi.spyOn(server, "pull");
    await runner.load();
    await runner.syncNow();
    expect(pulls.mock.calls[0][0]).toBe(99);
    pulls.mockClear();
    const reopened = open();
    await reopened.load();
    await reopened.syncNow();
    expect(pulls.mock.calls[0][0]).toBe(0);
    expect(last()).toMatchObject({ unreadable: true });
  });
});
