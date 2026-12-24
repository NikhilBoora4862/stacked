import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildBackupFile,
  importConfirmation,
  KEEPS_LOANS_NOTE,
  parseBackup,
  serializeBackup,
  summarize,
} from "@/lib/backup";
import { PAY_SCHEDULE_ID, StackedDB } from "@/lib/db";
import { buildDemoData } from "@/lib/demo";
import {
  deleteBill,
  deleteDebt,
  getBill,
  getDebt,
  putBill,
  putDebt,
  readAllData,
  replaceAllData,
} from "@/lib/repo";
import { readStatement } from "@/lib/statement";
import type { Bill, CardDebt, LoanDebt } from "@/lib/types";

/*
 * The v7 upgrade (two new tables for Loans: debts and bills) for people
 * already on v6, which is what main ships: every stored row stays byte for
 * byte, the new tables start empty, and backups work with and without the
 * new sections.
 */

const TODAY = "2026-12-22";
const names: string[] = [];
let n = 0;
const fresh = (label: string) => {
  const name = `v7-${label}-${n++}`;
  names.push(name);
  return name;
};
afterEach(async () => {
  for (const name of names.splice(0)) await Dexie.delete(name);
});

/** The sample data as main has it: no debts or bills. */
const sample = { ...buildDemoData(TODAY) };
delete sample.debts;
delete sample.bills;

const mortgage: LoanDebt = {
  id: "d1",
  type: "mortgage",
  name: "Condo",
  lender: "Rocket Mortgage",
  amountCents: 215_000_00,
  aprPercent: 6.5,
  termMonths: 360,
  startDate: "2025-08-14",
  paymentDay: 1,
  escrowCents: 310_00,
  pmiCents: 85_00,
  monthlyExtras: [{ from: "2026-01-01", cents: 50_00 }],
  lumpSums: [{ date: "2026-06-01", cents: 1_000_00 }],
  createdAt: "2026-12-20T10:00:00.000Z",
};
const card: CardDebt = {
  id: "d2",
  type: "card",
  name: "Everyday card",
  amountCents: 1_240_50,
  aprPercent: 24.99,
  startDate: "2026-12-20",
  paymentDay: 18,
  payment: { kind: "fixed", cents: 90_00 },
  monthlyExtras: [],
  lumpSums: [],
  createdAt: "2026-12-20T11:00:00.000Z",
};
const rent: Bill = {
  id: "b1",
  name: "Electric",
  amountCents: 84_20,
  frequency: "monthly",
  dueDate: "2026-12-31",
  category: "utilities",
  createdAt: "2026-12-20T12:00:00.000Z",
};

const transactions = (() => {
  const r = readStatement(readFileSync(new URL("./fixtures/statements/chase-card.csv", import.meta.url), "utf8"));
  if (r.status !== "ok") throw new Error("fixture");
  return r.transactions.map((t) => ({ ...t, importedAt: "2026-12-15T10:00:00.000Z" }));
})();

/** A v6 database, declared exactly as main's StackedDB declares it, with a user's data in it. */
async function makeV6Database(name: string) {
  const old = new Dexie(name);
  old.version(1).stores({ plans: "id, createdAt", paymentStatuses: "[planId+index], planId" });
  old.version(2).stores({ paySchedule: "id" });
  old.version(3).stores({ extraPayments: "id, planId" });
  old.version(4).stores({ subscriptions: "id, createdAt" });
  old.version(5).stores({ subscriptions: "id, createdAt" });
  old.version(6).stores({ transactions: "id, date, merchantKey, importedAt", watchdogDismissals: "id" });
  await old.open();
  await old.table("plans").bulkPut(sample.plans);
  await old.table("paymentStatuses").bulkPut(sample.paymentStatuses);
  await old.table("extraPayments").put({
    id: "extra-1",
    planId: sample.plans[0].id,
    kind: "extra",
    amountCents: 1000,
    date: "2026-12-10",
    allocations: [{ index: 3, cents: 1000 }],
    createdAt: "2026-12-10T09:00:00.000Z",
  });
  await old.table("paySchedule").put({ id: PAY_SCHEDULE_ID, ...sample.paySchedule! });
  await old.table("subscriptions").bulkPut(sample.subscriptions!);
  await old.table("transactions").bulkPut(transactions);
  await old.table("watchdogDismissals").put({ id: "fee:abc", dismissedAt: "2026-12-15T10:05:00.000Z" });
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

describe("opening a v6 database with the v7 schema", () => {
  it("keeps every row of every table byte for byte and adds two empty tables", async () => {
    const name = fresh("rows");
    await makeV6Database(name);
    const before = await rawDump(name);
    expect(before.verno).toBe(6);
    expect(Object.values(before.tables).every((rows) => rows.length > 0)).toBe(true);

    // Opened more than once: nothing changes the second time either.
    for (let i = 0; i < 2; i++) {
      const db = new StackedDB(name);
      await db.open();
      expect(db.verno).toBe(8);
      db.close();
    }

    const after = await rawDump(name);
    const { debts, bills, syncRows, syncState, ...old } = after.tables;
    expect(JSON.stringify(old.plans)).toBe(JSON.stringify(before.tables.plans));
    expect(old).toEqual(before.tables);
    expect([debts, bills]).toEqual([[], []]);
    expect([syncRows, syncState]).toEqual([[], []]); // v8
    for (const [table, idx] of Object.entries(before.indexes)) expect(after.indexes[table], table).toEqual(idx);
  });

  it("reads the same data as before, with no debts or bills", async () => {
    const name = fresh("read");
    await makeV6Database(name);
    const db = new StackedDB(name);
    const data = await readAllData(db);
    expect(data.plans).toHaveLength(sample.plans.length);
    expect(data.paySchedule).toEqual(sample.paySchedule);
    expect(data.transactions).toHaveLength(transactions.length);
    expect(data.watchdogDismissals).toHaveLength(1);
    expect(data.debts).toEqual([]);
    expect(data.bills).toEqual([]);
    db.close();
  });
});

describe("storing debts and bills", () => {
  it("adds, reads, replaces and deletes", async () => {
    const db = new StackedDB(fresh("crud"));
    await putDebt(mortgage, db);
    await putDebt(card, db);
    await putBill(rent, db);
    expect(await getDebt("d1", db)).toEqual(mortgage);
    await putDebt({ ...mortgage, name: "House" }, db);
    expect((await getDebt("d1", db))?.name).toBe("House");
    expect((await readAllData(db)).debts?.map((d) => d.id)).toEqual(["d1", "d2"]);
    await deleteDebt("d1", db);
    expect(await getDebt("d1", db)).toBeUndefined();
    expect(await getBill("b1", db)).toEqual(rent);
    await deleteBill("b1", db);
    expect(await getBill("b1", db)).toBeUndefined();
    db.close();
  });
});

describe("backups with debts and bills", () => {
  const data = { ...sample, debts: [mortgage, card], bills: [rent] };
  const file = (patch: object = {}) =>
    JSON.stringify({ ...buildBackupFile(data, "2026-12-22T00:00:00.000Z"), ...patch });

  it("round-trips through a file and the database", async () => {
    const from = new StackedDB(fresh("from"));
    await replaceAllData(data, from);
    const stored = await readAllData(from);
    const parsed = parseBackup(serializeBackup(buildBackupFile(stored, "2026-12-22T00:00:00.000Z")));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.debts).toEqual([mortgage, card]);
    expect(parsed.data.bills).toEqual([rent]);
    expect(summarize(parsed.data)).toMatch(/2 debts, 1 bill/);
    const to = new StackedDB(fresh("to"));
    await replaceAllData(parsed.data, to);
    expect(await readAllData(to)).toEqual(stored);
    from.close();
    to.close();
  });

  it("an older backup imports fine and leaves stored debts and bills alone", async () => {
    const db = new StackedDB(fresh("older"));
    await putDebt(mortgage, db);
    await putBill(rent, db);
    const older = serializeBackup(buildBackupFile(sample, "2026-12-01T00:00:00.000Z"));
    expect(older).not.toContain('"debts"');
    const parsed = parseBackup(older);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const current = await readAllData(db);
    expect(importConfirmation(current, parsed.data, null, TODAY).note).toBe(KEEPS_LOANS_NOTE);
    expect(importConfirmation({ ...current, debts: [], bills: [] }, parsed.data, null, TODAY).note).toBeNull();
    await replaceAllData(parsed.data, db);
    const after = await readAllData(db);
    expect(after.plans).toHaveLength(sample.plans.length);
    expect(after.debts).toEqual([mortgage]);
    expect(after.bills).toEqual([rent]);
    // An empty section clears them.
    await replaceAllData({ ...parsed.data, debts: [], bills: [] }, db);
    expect(await db.debts.count()).toBe(0);
    expect(await db.bills.count()).toBe(0);
    db.close();
  });

  it("drops unknown properties and refuses rows that aren't valid", () => {
    const ok = parseBackup(file({ debts: [{ ...mortgage, junk: 1 }] }));
    expect(ok.ok && ok.data.debts![0]).toEqual(mortgage);
    const other = parseBackup(file({ bills: [{ ...rent, category: "from-the-future" }] }));
    expect(other.ok && other.data.bills![0].category).toBe("other");
    const bad: object[] = [
      { debts: "no" },
      { debts: [mortgage, mortgage] },
      { debts: [{ ...mortgage, type: "boat" }] },
      { debts: [{ ...mortgage, amountCents: 1.5 }] },
      { debts: [{ ...mortgage, aprPercent: -1 }] },
      { debts: [{ ...mortgage, termMonths: 5000 }] },
      { debts: [{ ...mortgage, paymentDay: 32 }] },
      { debts: [{ ...mortgage, startDate: "2025-02-30" }] },
      { debts: [{ ...mortgage, lumpSums: [{ date: "x", cents: 1 }] }] },
      { debts: [{ ...mortgage, monthlyExtras: [{ from: "2026-01-01", cents: -1 }] }] },
      { debts: [{ ...card, payment: { kind: "whatever" } }] },
      { debts: [{ ...card, payment: undefined }] },
      { bills: [{ ...rent, amountCents: 0 }] },
      { bills: [{ ...rent, frequency: "daily" }] },
      { bills: [rent, rent] },
    ];
    for (const patch of bad) expect(parseBackup(file(patch)).ok, JSON.stringify(patch)).toBe(false);
  });
});
