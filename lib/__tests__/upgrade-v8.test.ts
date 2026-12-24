import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import { buildBackupFile, serializeBackup } from "@/lib/backup";
import { PAY_SCHEDULE_ID, StackedDB } from "@/lib/db";
import { buildDemoData } from "@/lib/demo";
import { putBill, readAllData, replaceAllData } from "@/lib/repo";
import { readStatement } from "@/lib/statement";
import { noteEdits, startSync } from "@/lib/sync-local";

/*
 * The v8 upgrade (two new tables for sync: syncRows and syncState) for
 * people already on v7, which is what main ships: every stored row stays
 * byte for byte, both tables start empty and stay empty without an account,
 * and neither ends up in a backup.
 */

const TODAY = "2026-12-24";
const names: string[] = [];
let n = 0;
const fresh = (label: string) => {
  const name = `v8-${label}-${n++}`;
  names.push(name);
  return name;
};
afterEach(async () => {
  for (const name of names.splice(0)) await Dexie.delete(name);
});

const sample = buildDemoData(TODAY);
const extra = {
  id: "extra-1",
  planId: sample.plans[0].id,
  kind: "extra" as const,
  amountCents: 1000,
  date: "2026-12-10",
  allocations: [{ index: 3, cents: 1000 }],
  createdAt: "2026-12-10T09:00:00.000Z",
};
const transactions = (() => {
  const r = readStatement(readFileSync(new URL("./fixtures/statements/chase-card.csv", import.meta.url), "utf8"));
  if (r.status !== "ok") throw new Error("fixture");
  return r.transactions.map((t) => ({ ...t, importedAt: "2026-12-15T10:00:00.000Z" }));
})();

/** The schema exactly as main's StackedDB declares it. */
function v7(name: string) {
  const old = new Dexie(name);
  old.version(1).stores({ plans: "id, createdAt", paymentStatuses: "[planId+index], planId" });
  old.version(2).stores({ paySchedule: "id" });
  old.version(3).stores({ extraPayments: "id, planId" });
  old.version(4).stores({ subscriptions: "id, createdAt" });
  old.version(5).stores({ subscriptions: "id, createdAt" });
  old.version(6).stores({ transactions: "id, date, merchantKey, importedAt", watchdogDismissals: "id" });
  old.version(7).stores({ debts: "id, createdAt", bills: "id, createdAt" });
  return old;
}

/** A v7 database with something in every table. */
async function makeV7Database(name: string) {
  const old = v7(name);
  await old.open();
  await old.table("plans").bulkPut(sample.plans);
  await old.table("paymentStatuses").bulkPut(sample.paymentStatuses);
  await old.table("extraPayments").put(extra);
  await old.table("paySchedule").put({ id: PAY_SCHEDULE_ID, ...sample.paySchedule! });
  await old.table("subscriptions").bulkPut(sample.subscriptions!);
  await old.table("transactions").bulkPut(transactions);
  await old.table("watchdogDismissals").put({ id: "fee:abc", dismissedAt: "2026-12-15T10:05:00.000Z" });
  await old.table("debts").bulkPut(sample.debts!);
  await old.table("bills").bulkPut(sample.bills!);
  old.close();
}

async function rawDump(name: string) {
  const raw = new Dexie(name);
  await raw.open();
  const tables: Record<string, unknown[]> = {};
  for (const table of raw.tables) tables[table.name] = await table.toArray();
  const indexes = Object.fromEntries(raw.tables.map((t) => [t.name, t.schema.indexes.map((i) => i.name).sort()]));
  const verno = raw.verno;
  raw.close();
  return { verno, tables, indexes };
}

describe("opening a v7 database with the v8 schema", () => {
  it("keeps every row of every table byte for byte and adds two empty tables", async () => {
    const name = fresh("rows");
    await makeV7Database(name);
    const before = await rawDump(name);
    expect(before.verno).toBe(7);
    expect(Object.keys(before.tables)).toHaveLength(9);
    expect(Object.values(before.tables).every((rows) => rows.length > 0)).toBe(true);

    // Opened more than once: nothing changes the second time either.
    for (let i = 0; i < 2; i++) {
      const db = new StackedDB(name);
      await db.open();
      expect(db.verno).toBe(8);
      db.close();
    }

    const after = await rawDump(name);
    const { syncRows, syncState, ...old } = after.tables;
    expect(JSON.stringify(old)).toBe(JSON.stringify(before.tables));
    expect([syncRows, syncState]).toEqual([[], []]);
    for (const [table, idx] of Object.entries(before.indexes)) expect(after.indexes[table], table).toEqual(idx);
  });

  it("both stay empty without an account, whatever is saved or imported", async () => {
    const db = new StackedDB(fresh("no-account"));
    await replaceAllData(sample, db);
    await putBill({ ...sample.bills![0], name: "Water" }, db);
    expect(await noteEdits(db, Date.now())).toBe(0);
    expect(await db.syncRows.count()).toBe(0);
    expect(await db.syncState.count()).toBe(0);
    db.close();
  });

  it("a version of the site from before sync still opens it, and saves to it", async () => {
    // What happens if the site has to be put back to an earlier version.
    const name = fresh("rollback");
    await makeV7Database(name);
    const current = new StackedDB(name);
    await startSync(current, { userId: "u", keyId: "k" }, { changes: [], cursor: 4, unreadable: 0 }, "merge", 1000);
    current.close();

    const old = v7(name);
    await old.open();
    expect(await old.table("plans").count()).toBe(sample.plans.length);
    await old.table("plans").delete(sample.plans[1].id);
    await old.table("bills").put({ ...sample.bills![0], name: "Water" });
    old.close();

    // Back on this version: sync picks up what was changed in between.
    const again = new StackedDB(name);
    expect((await again.syncState.get("sync"))?.cursor).toBe(4);
    expect(await noteEdits(again, 2000)).toBe(2);
    expect(await again.syncRows.get(`plan:${sample.plans[1].id}`)).toMatchObject({ json: null, updatedAt: 2000, dirty: 1 });
    again.close();
  });
});

describe("backups and sync", () => {
  it("a backup holds nothing about sync", async () => {
    const db = new StackedDB(fresh("backup"));
    await replaceAllData(sample, db);
    const before = serializeBackup(buildBackupFile(await readAllData(db), "2026-12-24T00:00:00.000Z"));
    await startSync(db, { userId: "user-1", keyId: "key-1" }, { changes: [], cursor: 0, unreadable: 0 }, "merge", 1000);
    const after = serializeBackup(buildBackupFile(await readAllData(db), "2026-12-24T00:00:00.000Z"));
    expect(after).toBe(before);
    expect(after).not.toMatch(/sync|user-1|key-1/);
    db.close();
  });

  it("importing one doesn't undo sync: what it changed is noted like any edit", async () => {
    const db = new StackedDB(fresh("import"));
    await replaceAllData(sample, db);
    await startSync(db, { userId: "u", keyId: "k" }, { changes: [], cursor: 0, unreadable: 0 }, "merge", 1000);
    await db.syncRows.toCollection().modify({ dirty: 0 });
    await replaceAllData({ ...sample, plans: sample.plans.slice(1) }, db);
    expect(await db.syncState.count()).toBe(1);
    await noteEdits(db, 2000);
    const dirty = await db.syncRows.where("dirty").equals(1).toArray();
    expect(dirty.map((r) => r.key)).toEqual([`plan:${sample.plans[0].id}`]);
    expect(dirty[0].json).toBeNull();
    db.close();
  });
});
