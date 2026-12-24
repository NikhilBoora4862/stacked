import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildBackupFile, parseBackup, serializeBackup } from "@/lib/backup";
import { createKeys } from "@/lib/crypto";
import { PAY_SCHEDULE_ID, StackedDB } from "@/lib/db";
import { buildDemoData } from "@/lib/demo";
import * as repo from "@/lib/repo";
import {
  applyChanges,
  type Change,
  ChangedError,
  type Choice,
  contentsOf,
  type Download,
  dropStrays,
  forgetKey,
  markSent,
  markSynced,
  noteEdits,
  readAgain,
  readState,
  rememberKey,
  startSync,
  StoppedError,
  stopSync,
  unsent,
} from "@/lib/sync-local";
import { readRecords } from "@/lib/sync-records";
import type { Bill, ExtraPayment, Plan } from "@/lib/types";

/* Sync's side of the database on one device: no network, no encryption. */

let db: StackedDB;
let n = 0;
beforeEach(() => {
  db = new StackedDB(`sync-local-${n++}`);
});
afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

const ACCOUNT = { userId: "user-1", keyId: "key-1" };
const nothing: Download = { changes: [], cursor: 0, unreadable: 0 };
const page = (changes: Change[], cursor = 1, unreadable = 0): Download => ({ changes, cursor, unreadable });

const bill = (id: string, name = id): Bill => ({
  id,
  name,
  amountCents: 1000,
  frequency: "monthly",
  dueDate: "2026-12-31",
  category: "utilities",
  createdAt: "2026-12-20T12:00:00.000Z",
});
const plan = (id: string, installmentCount = 4): Plan => ({
  id,
  provider: "afterpay",
  merchant: "Nike",
  purchaseCents: 14000,
  planType: "pay_in_4",
  startDate: "2026-12-01",
  installmentCount,
  firstPaymentAtPurchase: true,
  createdAt: "2026-12-01T12:00:00.000Z",
});
const billChange = (id: string, name: string | null, updatedAt: number): Change => ({
  type: "bill",
  id,
  row: name === null ? null : bill(id, name),
  updatedAt,
});

const names = async () => (await db.bills.toArray()).map((b) => b.name).sort();
const row = (key: string) => db.syncRows.get(key);
/** Starts sync with everything here already on the server. */
async function begin(now = 100) {
  await startSync(db, ACCOUNT, nothing, "merge", now);
  await db.syncRows.toCollection().modify({ dirty: 0 });
  return (await readState(db))!;
}

describe("finding edits", () => {
  it("does nothing on a device that doesn't sync", async () => {
    await repo.putBill(bill("a"), db);
    expect(await noteEdits(db, 500)).toBe(0);
    expect(await db.syncRows.count()).toBe(0);
    expect(await readState(db)).toBeUndefined();
  });

  it("notes what was added, changed and deleted, once each", async () => {
    await repo.putBill(bill("a"), db);
    await repo.putBill(bill("b"), db);
    await begin();
    expect(await noteEdits(db, 200)).toBe(0);

    await repo.putBill(bill("a", "Water"), db);
    await repo.deleteBill("b", db);
    await repo.putBill(bill("c"), db);
    expect(await noteEdits(db, 300)).toBe(3);
    expect(await row("bill:a")).toMatchObject({ updatedAt: 300, dirty: 1 });
    expect((await row("bill:a"))?.json).toContain("Water");
    expect(await row("bill:b")).toEqual({ key: "bill:b", json: null, updatedAt: 300, dirty: 1 });
    expect(await row("bill:c")).toMatchObject({ updatedAt: 300, dirty: 1 });
    // Nothing new: the times stay as they were.
    expect(await noteEdits(db, 400)).toBe(0);
    expect(await row("bill:a")).toMatchObject({ updatedAt: 300 });
  });

  it("saving the same thing again isn't an edit", async () => {
    await repo.putBill(bill("a"), db);
    await begin();
    await repo.putBill({ ...bill("a") }, db);
    await repo.putBill(Object.fromEntries(Object.entries(bill("a")).reverse()) as unknown as Bill, db);
    expect(await noteEdits(db, 300)).toBe(0);
  });

  it("an edit is always later than what it replaces, even if this device's clock is behind", async () => {
    await repo.putBill(bill("a"), db);
    await begin(5000);
    await repo.putBill(bill("a", "Water"), db);
    await noteEdits(db, 10);
    expect(await row("bill:a")).toMatchObject({ updatedAt: 5001 });
    await repo.deleteBill("a", db);
    await noteEdits(db, 10);
    expect(await row("bill:a")).toMatchObject({ json: null, updatedAt: 5002 });
    // Undo.
    await repo.putBill(bill("a", "Water"), db);
    await noteEdits(db, 10);
    expect(await row("bill:a")).toMatchObject({ updatedAt: 5003, dirty: 1 });
  });

  it("no way of saving data goes unnoticed", async () => {
    const sample = buildDemoData("2026-12-24");
    await repo.replaceAllData(sample, db);
    await begin();
    const [first, second] = sample.plans;
    const extra: ExtraPayment = {
      id: "extra-1",
      planId: second.id,
      kind: "extra",
      amountCents: 100,
      date: "2026-12-10",
      allocations: [{ index: 0, cents: 100 }],
      createdAt: "2026-12-10T09:00:00.000Z",
    };
    const sub = sample.subscriptions![0];
    const snapshot = (await repo.snapshotPlan(first.id, db))!;
    // What each write changes, and whether sync noticed.
    const writes: Record<string, () => Promise<unknown>> = {
      addPlan: () => repo.addPlan(plan("new"), db),
      updatePlan: () => repo.updatePlan({ ...second, merchant: "Elsewhere" }, { clearStatuses: true }, db),
      addExtraPayment: () => repo.addExtraPayment(extra, db),
      deleteExtraPayment: () => repo.deleteExtraPayment(extra.id, db),
      setPaymentStatus: () => repo.setPaymentStatus("new", 0, "paid", db, "2026-12-01"),
      restorePaymentStatus: () => repo.restorePaymentStatus("new", 0, undefined, db),
      deletePlan: () => repo.deletePlan(first.id, db),
      restorePlan: () => repo.restorePlan(snapshot, db),
      savePaySchedule: () => repo.savePaySchedule({ ...sample.paySchedule!, netPayCents: 1 }, db),
      putSubscription: () => repo.putSubscription({ ...sub, name: "Other" }, db),
      deleteSubscription: () => repo.deleteSubscription(sub.id, db),
      putDebt: () => repo.putDebt({ ...sample.debts![0], name: "Other" }, db),
      deleteDebt: () => repo.deleteDebt(sample.debts![0].id, db),
      putBill: () => repo.putBill(bill("new"), db),
      deleteBill: () => repo.deleteBill("new", db),
      replaceAllData: () => repo.replaceAllData({ ...sample, plans: [plan("only")], paymentStatuses: [], extraPayments: [] }, db),
    };
    // Every function in repo.ts that writes something that syncs is above.
    const local = ["addTransactions", "deleteImportedTransactions", "restoreTransactions", "dismissFinding", "undismissFinding"];
    const reads = Object.keys(repo).filter((name) => /^(get|read|snapshot)/.test(name));
    expect(Object.keys(repo).sort()).toEqual([...Object.keys(writes), ...local, ...reads].sort());

    let now = 1000;
    for (const [name, write] of Object.entries(writes)) {
      await write();
      expect(await noteEdits(db, now++), name).toBeGreaterThan(0);
    }
  });

  it("importing a statement, or calling a finding normal, isn't an edit", async () => {
    await begin();
    await repo.addTransactions([{ id: "t1", date: "2026-12-01", amountCents: 100 } as never], "2026-12-24T00:00:00.000Z", db);
    await repo.dismissFinding("fee:abc", "2026-12-24T00:00:00.000Z", db);
    expect(await noteEdits(db, 300)).toBe(0);
  });
});

describe("saving what arrives", () => {
  it("adds, changes and deletes, and remembers how far it got", async () => {
    await repo.putBill(bill("a"), db);
    await repo.putBill(bill("b"), db);
    const state = await begin();
    await applyChanges(db, state, page([billChange("a", "Water", 200), billChange("b", null, 200), billChange("c", "Gas", 200)], 7), 300);
    expect(await names()).toEqual(["Gas", "Water"]);
    expect(await readState(db)).toMatchObject({ cursor: 7, unreadable: 0 });
    // None of that is an edit made here.
    expect(await noteEdits(db, 400)).toBe(0);
    expect(await unsent(db)).toEqual([]);
  });

  it("the later edit wins, whichever arrives last", async () => {
    await repo.putBill(bill("a"), db);
    const state = await begin(100);
    await repo.putBill(bill("a", "Mine"), db);
    await noteEdits(db, 300);
    await applyChanges(db, state, page([billChange("a", "Older", 299)]), 400);
    expect(await names()).toEqual(["Mine"]);
    expect(await row("bill:a")).toMatchObject({ updatedAt: 300, dirty: 1 });
    await applyChanges(db, state, page([billChange("a", "Newer", 301)]), 400);
    expect(await names()).toEqual(["Newer"]);
    expect(await row("bill:a")).toMatchObject({ updatedAt: 301, dirty: 0 });
  });

  it("at exactly the same time, the server's copy wins, so every device agrees", async () => {
    const state = await begin();
    await repo.putBill(bill("a", "Mine"), db);
    await noteEdits(db, 300);
    await applyChanges(db, state, page([billChange("a", "Theirs", 300)]), 400);
    expect(await names()).toEqual(["Theirs"]);
    expect(await unsent(db)).toEqual([]);
  });

  it("deleting and editing the same thing: the later one wins too", async () => {
    await repo.putBill(bill("a"), db);
    await repo.putBill(bill("b"), db);
    const state = await begin(100);
    await repo.deleteBill("a", db);
    await repo.putBill(bill("b", "Edited"), db);
    await noteEdits(db, 300);
    await applyChanges(db, state, page([billChange("a", "Edited there", 400), billChange("b", null, 200)]), 500);
    expect(await names()).toEqual(["Edited", "Edited there"]);
  });

  it("an edit not noted yet isn't lost to an older change that arrives", async () => {
    await repo.putBill(bill("a"), db);
    const state = await begin(100);
    await repo.putBill(bill("a", "Just typed"), db);
    // No noteEdits in between: applying does it first.
    await applyChanges(db, state, page([billChange("a", "Older", 200)]), 300);
    expect(await names()).toEqual(["Just typed"]);
    expect(await row("bill:a")).toMatchObject({ updatedAt: 300, dirty: 1 });
  });

  it("the same page twice changes nothing", async () => {
    const state = await begin();
    const changes = page([billChange("a", "Water", 200), billChange("b", null, 200)], 9);
    await applyChanges(db, state, changes, 300);
    const before = [await db.bills.toArray(), await db.syncRows.toArray(), await readState(db)];
    await applyChanges(db, state, changes, 400);
    expect([await db.bills.toArray(), await db.syncRows.toArray(), await readState(db)]).toEqual(before);
  });

  it("if saving fails partway, none of it is kept, and it isn't counted as read", async () => {
    await repo.putBill(bill("a"), db);
    const state = await begin();
    const before = await db.syncRows.toArray();
    const broken = { type: "bill", id: "x", row: { name: "no id, so it can't be stored" }, updatedAt: 900 } as unknown as Change;
    await expect(applyChanges(db, state, page([billChange("a", "Water", 900), broken], 7), 300)).rejects.toThrow();
    expect(await names()).toEqual(["a"]);
    expect(await db.syncRows.toArray()).toEqual(before);
    expect(await readState(db)).toEqual(state);
  });

  it("counts what it couldn't read, until it reads again from the start", async () => {
    const state = await begin();
    await applyChanges(db, state, page([], 5, 2), 300);
    await applyChanges(db, state, page([], 6, 1), 300);
    expect(await readState(db)).toMatchObject({ cursor: 6, unreadable: 3 });
    await readAgain(db);
    expect(await readState(db)).toMatchObject({ cursor: 0, unreadable: 0 });
    await applyChanges(db, state, page([], 6), 300);
    await readAgain(db);
    expect(await readState(db)).toMatchObject({ cursor: 6 });
  });

  it("nothing is saved once this device has stopped, or changed account", async () => {
    const state = await begin();
    const change = page([billChange("a", "Late", 900)], 9);
    await stopSync(db);
    await expect(applyChanges(db, state, change, 300)).rejects.toThrow(StoppedError);
    await expect(markSynced(db, state, 300)).rejects.toThrow(StoppedError);
    await startSync(db, { ...ACCOUNT, userId: "user-2" }, nothing, "merge", 400);
    await expect(applyChanges(db, state, change, 500)).rejects.toThrow(StoppedError);
    await startSync(db, { ...ACCOUNT, keyId: "key-2" }, nothing, "merge", 400);
    await expect(applyChanges(db, state, change, 500)).rejects.toThrow(StoppedError);
    expect(await names()).toEqual([]);
  });
});

describe("sending", () => {
  it("plans go before their payments, and only what's new", async () => {
    await repo.putBill(bill("a"), db);
    await begin();
    await repo.setPaymentStatus("p", 0, "paid", db, "2026-12-01");
    await repo.addPlan(plan("p"), db);
    await noteEdits(db, 300);
    expect((await unsent(db)).map((r) => r.key)).toEqual(["plan:p", "payment:p#0"]);
  });

  it("something edited again while it was being sent still has to go", async () => {
    await repo.putBill(bill("a"), db);
    await repo.putBill(bill("b"), db);
    await startSync(db, ACCOUNT, nothing, "merge", 100);
    const state = (await readState(db))!;
    const sent = await unsent(db);
    await repo.putBill(bill("a", "Again"), db);
    await noteEdits(db, 200);
    await markSent(db, state, sent);
    expect((await unsent(db)).map((r) => [r.key, r.updatedAt])).toEqual([["bill:a", 200]]);
  });

  it("records when it last finished", async () => {
    const state = await begin();
    expect(state.syncedAt).toBeNull();
    await markSynced(db, state, 777);
    expect(await readState(db)).toEqual({ ...state, syncedAt: 777 });
  });
});

describe("payments without a plan", () => {
  const status = (planId: string, index: number) => ({ planId, index, status: "missed" as const });
  const extra = (id: string, planId: string, ...indexes: number[]): ExtraPayment => ({
    id,
    planId,
    kind: "extra",
    amountCents: 100 * indexes.length,
    date: "2026-12-10",
    allocations: indexes.map((index) => ({ index, cents: 100 })),
    createdAt: "2026-12-10T09:00:00.000Z",
  });
  const fill = async () => {
    await db.plans.put(plan("p", 4));
    await db.paymentStatuses.bulkPut([status("p", 0), status("p", 3), status("p", 4), status("gone", 0)]);
    await db.extraPayments.bulkPut([extra("ok", "p", 3, 2), extra("past the end", "p", 3, 4), extra("no plan", "gone", 0)]);
  };

  /** What a device keeps of a plan that was deleted, here or on another one. */
  const planDeleted = (id: string) =>
    db.syncRows.put({ key: `plan:${id}`, json: null, updatedAt: 90, dirty: 0 });

  it("go once everything has arrived, and that's sent like any delete", async () => {
    await fill();
    await begin();
    await planDeleted("gone");
    await dropStrays(db);
    expect((await db.paymentStatuses.toArray()).map((s) => `${s.planId}#${s.index}`)).toEqual(["p#0", "p#3"]);
    expect((await db.extraPayments.toArray()).map((e) => e.id)).toEqual(["ok"]);
    expect(await noteEdits(db, 300)).toBe(4);
    expect((await unsent(db)).every((r) => r.json === null)).toBe(true);
  });

  it("stay if their plan is only missing: nobody deleted it", async () => {
    await fill();
    await begin();
    await dropStrays(db);
    expect((await db.paymentStatuses.toArray()).map((s) => `${s.planId}#${s.index}`)).toEqual(["gone#0", "p#0", "p#3"]);
    expect((await db.extraPayments.toArray()).map((e) => e.id).sort()).toEqual(["no plan", "ok"]);
    // A backup made then leaves them out, so it can still be imported.
    const file = buildBackupFile(await repo.readAllData(db), "2026-12-24T00:00:00.000Z");
    expect(file.paymentStatuses.map((s) => s.planId)).toEqual(["p", "p"]);
    expect(file.extraPayments?.map((e) => e.id)).toEqual(["ok"]);
    expect(parseBackup(serializeBackup(file)).ok).toBe(true);
  });

  it("stay while something couldn't be read, or without sync", async () => {
    await fill();
    await dropStrays(db);
    expect(await db.paymentStatuses.count()).toBe(4);
    await begin();
    await planDeleted("gone");
    await db.syncState.update("sync", { unreadable: 1 });
    await dropStrays(db);
    expect(await db.paymentStatuses.count()).toBe(4);
    expect(await db.extraPayments.count()).toBe(3);
  });
});

describe("the first sync, when both sides have data", () => {
  // a: only here. b: the same on both. c: different. d: only there.
  // e: deleted there, still here. f: deleted there, never here.
  const there = page(
    [billChange("b", "b", 1000), billChange("c", "Theirs", 1000), billChange("d", "d", 1000), billChange("e", null, 1000), billChange("f", null, 1000)],
    42,
    1,
  );
  const start = async (choice: Choice) => {
    for (const id of ["a", "b", "e"]) await repo.putBill(bill(id), db);
    await repo.putBill(bill("c", "Mine"), db);
    await db.transactions.put({ id: "t", date: "2026-12-01" } as never);
    await startSync(db, ACCOUNT, there, choice, 50);
    expect(await readState(db)).toEqual({ id: "sync", ...ACCOUNT, cursor: 42, unreadable: 1, syncedAt: null });
    // Imported transactions are part of neither side.
    expect(await db.transactions.count()).toBe(1);
    // Whatever was chosen, there's nothing left over to notice.
    expect(await noteEdits(db, 60)).toBe(0);
    return (await unsent(db)).map((r) => [r.key, r.json === null ? null : (JSON.parse(r.json) as Bill).name, r.updatedAt]);
  };

  it("merge keeps everything from both, and the account's copy where they differ", async () => {
    const sent = await start("merge");
    expect(await names()).toEqual(["Theirs", "a", "b", "d", "e"]);
    // e comes back for everyone, so it's later than its delete.
    expect(sent).toEqual([["bill:a", "a", 50], ["bill:e", "e", 1001]]);
  });

  it("keeping this device's makes the account match it", async () => {
    const sent = await start("device");
    expect(await names()).toEqual(["Mine", "a", "b", "e"]);
    expect(sent).toEqual([["bill:a", "a", 50], ["bill:c", "Mine", 1001], ["bill:d", null, 1001], ["bill:e", "e", 1001]]);
  });

  it("keeping the account's makes this device match it, and sends nothing", async () => {
    const sent = await start("account");
    expect(await names()).toEqual(["Theirs", "b", "d"]);
    expect(sent).toEqual([]);
  });

  it("does nothing if this device has changed since the person was asked", async () => {
    for (const id of ["a", "b"]) await repo.putBill(bill(id), db);
    const changes: (() => Promise<unknown>)[] = [
      () => repo.putBill(bill("new"), db),
      () => repo.putBill(bill("a", "Edited"), db),
      () => repo.deleteBill("b", db),
    ];
    for (const change of changes) {
      const shown = contentsOf(await readRecords(db));
      await change();
      const now = await names();
      for (const choice of ["merge", "device", "account"] as const) {
        await expect(startSync(db, ACCOUNT, there, choice, 50, shown)).rejects.toThrow(ChangedError);
      }
      expect(await names()).toEqual(now);
      expect(await readState(db)).toBeUndefined();
    }
    // Asked again, with what's here now.
    await startSync(db, ACCOUNT, there, "account", 50, contentsOf(await readRecords(db)));
    expect(await names()).toEqual(["Theirs", "b", "d"]);
  });

  it("if it fails partway, this device is exactly as it was", async () => {
    await repo.putBill(bill("a"), db);
    const broken = { type: "bill", id: "x", row: { name: "no id" }, updatedAt: 900 } as unknown as Change;
    await expect(startSync(db, ACCOUNT, page([broken]), "account", 50)).rejects.toThrow();
    expect(await names()).toEqual(["a"]);
    expect(await db.syncRows.count()).toBe(0);
    expect(await readState(db)).toBeUndefined();
  });

  it("starting again replaces what sync knew, not the data", async () => {
    await repo.putBill(bill("a"), db);
    await begin();
    await db.syncRows.put({ key: "bill:old", json: "{}", updatedAt: 1, dirty: 0 });
    await startSync(db, { userId: "user-2", keyId: "key-2" }, nothing, "merge", 900);
    expect(await names()).toEqual(["a"]);
    expect(await db.syncRows.toArray()).toEqual([expect.objectContaining({ key: "bill:a", updatedAt: 900, dirty: 1 })]);
    expect(await readState(db)).toMatchObject({ userId: "user-2", keyId: "key-2", cursor: 0 });
  });
});

describe("the key on this device", () => {
  it("is only kept when asked, can't be read out, and can be forgotten", async () => {
    const { dataKey } = await createKeys(ACCOUNT.userId, "orbit lantern pickle granite");
    const held = { ...ACCOUNT, dataKey };
    // Not syncing: nowhere to keep it.
    await expect(rememberKey(db, held)).rejects.toThrow(StoppedError);
    await forgetKey(db);
    expect(await readState(db)).toBeUndefined();

    await begin();
    expect((await readState(db))?.dataKey).toBeUndefined();
    // A key for another account, or for a copy that's been replaced.
    await expect(rememberKey(db, { ...held, userId: "user-2" })).rejects.toThrow(StoppedError);
    await expect(rememberKey(db, { ...held, keyId: "key-2" })).rejects.toThrow(StoppedError);
    expect((await readState(db))?.dataKey).toBeUndefined();
    await rememberKey(db, held);
    const kept = (await readState(db))!.dataKey!;
    for (const key of [kept.records, kept.ids]) {
      expect(key.extractable).toBe(false);
      await expect(crypto.subtle.exportKey("raw", key)).rejects.toThrow();
    }
    await forgetKey(db);
    expect(await readState(db)).not.toHaveProperty("dataKey");
  });

  it("starting over forgets the old one", async () => {
    const { dataKey } = await createKeys(ACCOUNT.userId, "orbit lantern pickle granite");
    await begin();
    await rememberKey(db, { ...ACCOUNT, dataKey });
    await startSync(db, { ...ACCOUNT, keyId: "key-2" }, nothing, "merge", 900);
    expect(await readState(db)).not.toHaveProperty("dataKey");
  });
});

describe("stopping", () => {
  it("leaves everything on the device", async () => {
    const sample = buildDemoData("2026-12-24");
    await repo.replaceAllData(sample, db);
    const before = await repo.readAllData(db);
    await begin();
    await stopSync(db);
    expect(await repo.readAllData(db)).toEqual(before);
    expect(await db.syncRows.count()).toBe(0);
    expect(await readState(db)).toBeUndefined();
    expect(await db.paySchedule.get(PAY_SCHEDULE_ID)).toBeDefined();
    expect((await readRecords(db)).length).toBeGreaterThan(20);
  });
});
