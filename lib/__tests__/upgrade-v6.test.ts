import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import { buildBackupFile, parseBackup, serializeBackup, summarize } from "@/lib/backup";
import { PAY_SCHEDULE_ID, StackedDB } from "@/lib/db";
import { buildDemoData } from "@/lib/demo";
import { paymentsForPlan } from "@/lib/plan-payments";
import {
  addTransactions,
  deleteImportedTransactions,
  dismissFinding,
  readAllData,
  readTransactions,
  replaceAllData,
  restoreTransactions,
  undismissFinding,
} from "@/lib/repo";
import { readStatement } from "@/lib/statement";
import { buildReport } from "@/lib/watchdog";
import type { StoredSubscription } from "@/lib/types";

/*
 * The v6 upgrade (two new tables for Import a statement: transactions and
 * watchdogDismissals) for people already on v5, which is what main ships.
 * These tests build a v5 database declared exactly as main declares it,
 * fill it with the app's own sample plans, payments, extra payments, pay
 * schedule and subscriptions (plus rows saved the way older versions saved
 * them), open it with today's StackedDB, and check that every stored row
 * is unchanged byte for byte and that everything the app works out from
 * them is the same. Then the new tables: importing, re-importing, deleting
 * with Undo, dismissing, and backups with and without the new sections.
 */

const TODAY = "2026-12-15";

const names: string[] = [];
let n = 0;
const fresh = (label: string) => {
  const name = `v6-${label}-${n++}`;
  names.push(name);
  return name;
};

afterEach(async () => {
  for (const name of names.splice(0)) await Dexie.delete(name);
});

const sample = buildDemoData(TODAY);

/** Saved by a version before free trials had a switch: status "trial", no isTrial. */
const oldTrial: StoredSubscription = {
  id: "sub-old-trial",
  name: "Paramount+",
  priceCents: 799,
  cycle: "monthly",
  nextRenewal: "2026-12-20",
  status: "trial",
  trialEnd: "2026-12-20",
  category: "streaming",
  priceHistory: [{ date: "2026-12-13", priceCents: 799 }],
  createdAt: "2026-12-13T12:00:00.000Z",
};

/** A v5 database, declared exactly as main's StackedDB declares it, with a user's data in it. */
async function makeV5Database(name: string) {
  const old = new Dexie(name);
  old.version(1).stores({ plans: "id, createdAt", paymentStatuses: "[planId+index], planId" });
  old.version(2).stores({ paySchedule: "id" });
  old.version(3).stores({ extraPayments: "id, planId" });
  old.version(4).stores({ subscriptions: "id, createdAt" });
  old.version(5).stores({ subscriptions: "id, createdAt" });
  await old.open();
  await old.table("plans").bulkPut(sample.plans);
  await old.table("paymentStatuses").bulkPut(sample.paymentStatuses);
  await old.table("extraPayments").bulkPut([
    {
      id: "extra-1",
      planId: sample.plans[0].id,
      kind: "extra",
      amountCents: 1000,
      date: "2026-12-10",
      allocations: [{ index: 3, cents: 1000 }],
      createdAt: "2026-12-10T09:00:00.000Z",
    },
  ]);
  await old.table("paySchedule").put({ id: PAY_SCHEDULE_ID, ...sample.paySchedule! });
  await old.table("subscriptions").bulkPut([...sample.subscriptions!, oldTrial]);
  old.close();
}

/** Every row of every table, read without the app's schema. */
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

const fixture = (f: string) => readFileSync(new URL(`./fixtures/statements/${f}`, import.meta.url), "utf8");
const chase = () => {
  const r = readStatement(fixture("chase-card.csv"));
  if (r.status !== "ok") throw new Error("fixture");
  return r.transactions;
};

describe("opening a v5 database with the v6 schema", () => {
  it("upgrades to v6, keeps every row of every table byte for byte, and adds two empty tables", async () => {
    const name = fresh("rows");
    await makeV5Database(name);
    const before = await rawDump(name);
    expect(before.verno).toBe(5);
    expect(before.tables.plans.length).toBeGreaterThan(3);
    expect(before.tables.paymentStatuses.length).toBeGreaterThan(0);
    expect(before.tables.subscriptions.length).toBeGreaterThan(3);

    const db = new StackedDB(name);
    await db.open();
    expect(db.verno).toBe(8);
    db.close();

    const after = await rawDump(name);
    expect(after.verno).toBe(8);
    const { transactions, watchdogDismissals, debts, bills, syncRows, syncState, ...old } = after.tables;
    expect([debts, bills]).toEqual([[], []]); // v7
    expect([syncRows, syncState]).toEqual([[], []]); // v8
    expect(old).toEqual(before.tables);
    expect(transactions).toEqual([]);
    expect(watchdogDismissals).toEqual([]);
    // The indexes the app queries by are all still there, plus the new ones.
    for (const [table, idx] of Object.entries(before.indexes)) expect(after.indexes[table], table).toEqual(idx);
    expect(after.indexes.transactions).toEqual(["date", "importedAt", "merchantKey"]);
  });

  it("reads the same plans, payments, pay schedule and subscriptions as before", async () => {
    const name = fresh("read");
    await makeV5Database(name);
    const db = new StackedDB(name);
    const data = await readAllData(db);
    expect(data.plans.map((p) => p.id).sort()).toEqual(sample.plans.map((p) => p.id).sort());
    expect(data.paySchedule).toEqual(sample.paySchedule);
    expect(data.subscriptions!.find((s) => s.id === oldTrial.id)).toMatchObject({ status: "active", isTrial: true, trialEndsOn: "2026-12-20" });
    for (const p of sample.plans) {
      const stored = data.plans.find((x) => x.id === p.id)!;
      const expected = paymentsForPlan(
        p,
        sample.paymentStatuses.filter((s) => s.planId === p.id),
        p.id === sample.plans[0].id ? data.extraPayments!.filter((e) => e.planId === p.id) : [],
      );
      expect(paymentsForPlan(stored, data.paymentStatuses.filter((s) => s.planId === p.id), data.extraPayments!.filter((e) => e.planId === p.id))).toEqual(expected);
    }
    expect(data.transactions).toEqual([]);
    expect(data.watchdogDismissals).toEqual([]);
    db.close();
  });

  it("is safe to open again and again", async () => {
    const name = fresh("again");
    await makeV5Database(name);
    const before = await rawDump(name);
    for (let i = 0; i < 3; i++) {
      const db = new StackedDB(name);
      await db.open();
      expect(db.verno).toBe(8);
      db.close();
    }
    const after = await rawDump(name);
    for (const [table, rows] of Object.entries(before.tables)) expect(after.tables[table], table).toEqual(rows);
  });
});

describe("the new tables, after the upgrade", () => {
  it("importing the same statement twice adds nothing the second time", async () => {
    const name = fresh("import");
    await makeV5Database(name);
    const db = new StackedDB(name);
    const rows = chase();
    expect(await addTransactions(rows, "2026-12-15T10:00:00.000Z", db)).toEqual({ added: rows.length, alreadyHad: 0 });
    expect(await addTransactions(rows, "2026-12-16T10:00:00.000Z", db)).toEqual({ added: 0, alreadyHad: rows.length });
    const stored = await readTransactions(db);
    expect(stored).toHaveLength(rows.length);
    // The first import's time is kept.
    expect(new Set(stored.map((t) => t.importedAt))).toEqual(new Set(["2026-12-15T10:00:00.000Z"]));
    // An overlapping statement adds only its new rows.
    const overlap = [...rows.slice(0, 2), { ...rows[0], id: "t-new", date: "2026-12-01" }];
    expect(await addTransactions(overlap, "2026-12-17T10:00:00.000Z", db)).toEqual({ added: 1, alreadyHad: 2 });
    db.close();
  });

  it("Delete imported transactions takes only those, and Undo puts them back", async () => {
    const name = fresh("delete");
    await makeV5Database(name);
    const db = new StackedDB(name);
    await addTransactions(chase(), "2026-12-15T10:00:00.000Z", db);
    await dismissFinding("fee:abc", "2026-12-15T10:05:00.000Z", db);
    const before = await readAllData(db);

    const removed = await deleteImportedTransactions(db);
    expect(removed).toHaveLength(chase().length);
    const after = await readAllData(db);
    expect(after.transactions).toEqual([]);
    // Everything else, dismissals included, is as it was.
    expect({ ...after, transactions: undefined }).toEqual({ ...before, transactions: undefined });

    await restoreTransactions(removed, db);
    expect(await readAllData(db)).toEqual(before);
    db.close();
  });

  it("This is normal is stored, and Undo forgets it", async () => {
    const db = new StackedDB(fresh("dismiss"));
    await dismissFinding("untracked:spotify:monthly:1199", "2026-12-15T10:00:00.000Z", db);
    await dismissFinding("untracked:spotify:monthly:1199", "2026-12-15T10:01:00.000Z", db);
    expect(await db.watchdogDismissals.toArray()).toEqual([{ id: "untracked:spotify:monthly:1199", dismissedAt: "2026-12-15T10:01:00.000Z" }]);
    await undismissFinding("untracked:spotify:monthly:1199", db);
    expect(await db.watchdogDismissals.count()).toBe(0);
    db.close();
  });

  it("the report reads what's stored, and a dismissal survives a re-import", async () => {
    const db = new StackedDB(fresh("report"));
    await addTransactions(chase(), "2026-12-15T10:00:00.000Z", db);
    const report = () =>
      db.transaction("r", db.transactions, db.watchdogDismissals, async () =>
        buildReport({
          transactions: await readTransactions(db),
          subscriptions: [],
          plans: [],
          dismissed: (await db.watchdogDismissals.toArray()).map((d) => d.id),
          today: TODAY,
        }),
      );
    const first = await report();
    const fee = first.look.find((f) => f.data.kind === "fee")!;
    expect(fee.title).toBe("Late fee");
    await dismissFinding(fee.id, "2026-12-15T10:00:00.000Z", db);
    await addTransactions(chase(), "2026-12-16T10:00:00.000Z", db);
    expect((await report()).look.find((f) => f.id === fee.id)).toBeUndefined();
    db.close();
  });
});

describe("backups and the new tables", () => {
  it("export and import round-trip transactions and dismissals", async () => {
    const from = new StackedDB(fresh("export"));
    await replaceAllData(sample, from);
    await addTransactions(chase(), "2026-12-15T10:00:00.000Z", from);
    await dismissFinding("fee:abc", "2026-12-15T10:05:00.000Z", from);
    const data = await readAllData(from);
    const text = serializeBackup(buildBackupFile(data, "2026-12-15T11:00:00.000Z"));

    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.summary.transactionCount).toBe(6);
    expect(summarize(parsed.data)).toMatch(/6 imported transactions/);

    const to = new StackedDB(fresh("import"));
    await replaceAllData(parsed.data, to);
    expect(await readAllData(to)).toEqual(data);
    from.close();
    to.close();
  });

  it("an older backup (no statement sections) imports and leaves stored transactions alone", async () => {
    const db = new StackedDB(fresh("old-backup"));
    await addTransactions(chase(), "2026-12-15T10:00:00.000Z", db);
    await dismissFinding("fee:abc", "2026-12-15T10:05:00.000Z", db);
    const { plans, paymentStatuses, paySchedule, subscriptions } = sample;
    // Exactly what main writes: no transactions, no watchdogDismissals.
    const oldFile = serializeBackup(buildBackupFile({ plans, paymentStatuses, paySchedule, subscriptions }, "2026-12-01T00:00:00.000Z"));
    expect(oldFile).not.toContain("transactions");
    const parsed = parseBackup(oldFile);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data).not.toHaveProperty("transactions");
    await replaceAllData(parsed.data, db);
    const after = await readAllData(db);
    expect(after.plans).toHaveLength(plans.length);
    expect(after.transactions).toHaveLength(6);
    expect(after.watchdogDismissals).toHaveLength(1);
    db.close();
  });

  it("an empty section clears them, like any other section", async () => {
    const db = new StackedDB(fresh("empty-section"));
    await addTransactions(chase(), "2026-12-15T10:00:00.000Z", db);
    await replaceAllData({ ...sample, transactions: [], watchdogDismissals: [] }, db);
    expect(await db.transactions.count()).toBe(0);
    db.close();
  });

  it("refuses a section that isn't valid", () => {
    const base = buildBackupFile(sample, "2026-12-15T00:00:00.000Z");
    const bad = (patch: object) => parseBackup(JSON.stringify({ ...base, ...patch }));
    const row = { ...chase()[0], importedAt: "2026-12-15T10:00:00.000Z" };
    expect(bad({ transactions: [row] }).ok).toBe(true);
    expect(bad({ transactions: "no" })).toMatchObject({ ok: false });
    expect(bad({ transactions: [{ ...row, amountCents: 1.5 }] })).toMatchObject({ ok: false, error: "Imported transaction 1 has an invalid amount." });
    expect(bad({ transactions: [{ ...row, date: "12/01/2026" }] })).toMatchObject({ ok: false });
    expect(bad({ transactions: [{ ...row, kind: "loan" }] })).toMatchObject({ ok: false });
    expect(bad({ transactions: [row, row] })).toMatchObject({ ok: false, error: "That backup lists the same imported transaction twice." });
    expect(bad({ watchdogDismissals: [{ id: "" }] })).toMatchObject({ ok: false });
    // Unknown properties are dropped.
    const parsed = bad({ transactions: [{ ...row, extra: "x" }] });
    expect(parsed.ok && parsed.data.transactions![0]).not.toHaveProperty("extra");
  });
});
