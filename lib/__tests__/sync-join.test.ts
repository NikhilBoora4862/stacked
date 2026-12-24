import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import { buildBackupFile, parseBackup, serializeBackup, summarize } from "@/lib/backup";
import { StackedDB } from "@/lib/db";
import { buildDemoData } from "@/lib/demo";
import { readAllData, replaceAllData } from "@/lib/repo";
import { asBackup, compareSides } from "@/lib/sync-join";
import type { Change } from "@/lib/sync-local";
import { readRecords } from "@/lib/sync-records";

const dbs: StackedDB[] = [];
const open = () => {
  const db = new StackedDB(`sync-join-${dbs.length}-${Math.random()}`);
  dbs.push(db);
  return db;
};
afterEach(async () => {
  for (const db of dbs.splice(0)) {
    db.close();
    await Dexie.delete(db.name);
  }
});

const sample = buildDemoData("2026-12-24");
const got = (changes: Change[]) => ({ changes, cursor: 1, unreadable: 0 });
const changesOf = async (db: StackedDB): Promise<Change[]> =>
  (await readRecords(db)).map((r) => ({ ...r, updatedAt: 1000 }));

describe("whether there's anything to ask", () => {
  it("only when both sides have something, and it isn't the same", async () => {
    const full = open();
    await replaceAllData(sample, full);
    const same = await changesOf(full);
    const deleted = same.map((c) => ({ ...c, row: null }));
    const edited = same.map((c) => (c.type === "bill" ? { ...c, row: { ...c.row, name: "Edited" } } : c));

    expect((await compareSides(open(), got([]))).ask).toBe(false);
    expect((await compareSides(open(), got(same))).ask).toBe(false);
    expect((await compareSides(full, got([]))).ask).toBe(false);
    // An account where everything was deleted has nothing to lose or to give.
    expect((await compareSides(full, got(deleted))).ask).toBe(false);
    expect((await compareSides(full, got(same))).ask).toBe(false);

    expect(await compareSides(full, got(edited))).toMatchObject({ ask: true, different: sample.bills!.length });
    expect(await compareSides(full, got(same.slice(1)))).toMatchObject({ ask: true, different: 0 });
    const extra: Change = { type: "bill", id: "new", row: { ...sample.bills![0], id: "new" }, updatedAt: 1 };
    expect((await compareSides(full, got([...same, extra]))).ask).toBe(true);
    expect((await compareSides(full, got([extra]))).ask).toBe(true);
  });

  it("always, when what's here came from someone else's account", async () => {
    const full = open();
    await replaceAllData(sample, full);
    const same = await changesOf(full);
    // An empty account would otherwise just take it all.
    expect((await compareSides(full, got([]), true)).ask).toBe(true);
    expect((await compareSides(full, got(same.slice(1)), true)).ask).toBe(true);
    // Nothing here, or nothing to add: no question to ask.
    expect((await compareSides(open(), got(same), true)).ask).toBe(false);
    expect((await compareSides(full, got(same), true)).ask).toBe(false);
  });

  it("says what each side has", async () => {
    const full = open();
    await replaceAllData(sample, full);
    const { device, account } = await compareSides(full, got((await changesOf(full)).filter((c) => c.type === "plan").slice(0, 1)));
    expect(summarize(device)).toBe(summarize({ ...sample, transactions: undefined }));
    expect(summarize(account)).toBe("1 plan");
  });
});

describe("a backup of what's in the account", () => {
  it("can be imported, and puts everything back except what was never there", async () => {
    const db = open();
    await replaceAllData(sample, db);
    const file = serializeBackup(buildBackupFile(asBackup(await readRecords(db)), "2026-12-24T00:00:00.000Z"));
    const parsed = parseBackup(file);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const other = open();
    await other.transactions.put({ id: "t", date: "2026-12-01" } as never);
    await replaceAllData(parsed.data, other);
    const { transactions: _t, watchdogDismissals: _d, ...rest } = await readAllData(db);
    const restored = await readAllData(other);
    expect(restored).toMatchObject(rest);
    // It has no list of imported transactions, so the ones here stay.
    expect(restored.transactions).toHaveLength(1);
    void [_t, _d];
  });

  it("can be imported even if a payment in the account has lost its plan", async () => {
    const db = open();
    await replaceAllData(sample, db);
    const withPayments = sample.paymentStatuses[0].planId;
    const records = (await readRecords(db)).filter((r) => r.id !== withPayments);
    const parsed = parseBackup(serializeBackup(buildBackupFile(asBackup(records), "2026-12-24T00:00:00.000Z")));
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.data.paymentStatuses.length).toBeLessThan(sample.paymentStatuses.length);
  });

  it("an empty account is an empty backup", () => {
    expect(asBackup([])).toEqual({
      plans: [],
      paymentStatuses: [],
      extraPayments: [],
      paySchedule: null,
      subscriptions: [],
      debts: [],
      bills: [],
    });
  });
});
