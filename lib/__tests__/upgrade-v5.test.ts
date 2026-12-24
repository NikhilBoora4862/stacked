import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import { buildBackupFile, parseBackup, serializeBackup } from "@/lib/backup";
import { PAY_SCHEDULE_ID, StackedDB } from "@/lib/db";
import { buildCalendar } from "@/lib/ics";
import { paymentsForPlan } from "@/lib/plan-payments";
import { getSubscription, putSubscription, readAllData, replaceAllData } from "@/lib/repo";
import {
  isBilling,
  nextChargeDate,
  sortSubscriptions,
  subscriptionAlerts,
  subscriptionState,
  subscriptionTotals,
  upcomingRenewals,
  withTrialKept,
} from "@/lib/subscriptions";
import type { Plan, StoredSubscription } from "@/lib/types";

/*
 * The v5 upgrade (free trials: isTrial, trialEndsOn, priceAfterTrial) for
 * people already on v4. These tests build a v4 database exactly as v4
 * declared it, fill it with rows the way v4 wrote them (no trial fields; a
 * trial was status "trial" with trialEnd), open it with today's StackedDB,
 * and check: every stored row is unchanged, byte for byte; the app reads
 * the old trial as a trial; nothing else reads differently; and backups
 * from before the fields import with defaults.
 */

const TODAY = "2026-12-05";

const names: string[] = [];
let n = 0;
const fresh = (label: string) => {
  const name = `v5-${label}-${n++}`;
  names.push(name);
  return name;
};

afterEach(async () => {
  for (const name of names.splice(0)) await Dexie.delete(name);
});

// ---------------------------------------------------------------------------
// What a v4 user has stored
// ---------------------------------------------------------------------------

const plan: Plan = {
  id: "plan-nike",
  provider: "afterpay",
  merchant: "Nike",
  purchaseCents: 14000,
  planType: "pay_in_4",
  startDate: "2026-11-27",
  installmentCount: 4,
  firstPaymentAtPurchase: true,
  createdAt: "2026-11-27T18:22:05.114Z",
};

/** Exactly as v4 wrote them: no isTrial, trialEndsOn or priceAfterTrial. */
const v4Subscriptions: StoredSubscription[] = [
  {
    id: "sub-netflix",
    name: "Netflix",
    priceCents: 1549,
    cycle: "monthly",
    nextRenewal: "2026-12-20",
    status: "active",
    category: "streaming",
    priceHistory: [{ date: "2025-01-20", priceCents: 1549 }],
    createdAt: "2025-01-20T12:00:00.000Z",
  },
  {
    id: "sub-disney",
    name: "Disney+",
    priceCents: 1399,
    cycle: "monthly",
    nextRenewal: "2026-12-07",
    status: "trial",
    trialEnd: "2026-12-07",
    category: "streaming",
    notes: "Cancel before the trial ends if done.",
    priceHistory: [{ date: "2026-11-30", priceCents: 1399 }],
    createdAt: "2026-11-30T12:00:00.000Z",
  },
  {
    // A v4 trial whose end date has already passed.
    id: "sub-max",
    name: "Max",
    priceCents: 999,
    cycle: "monthly",
    nextRenewal: "2026-12-01",
    status: "trial",
    trialEnd: "2026-12-01",
    category: "streaming",
    priceHistory: [{ date: "2026-11-24", priceCents: 999 }],
    createdAt: "2026-11-24T12:00:00.000Z",
  },
  {
    id: "sub-spotify",
    name: "Spotify Premium",
    priceCents: 1199,
    cycle: "monthly",
    nextRenewal: "2026-12-15",
    status: "paused",
    category: "music",
    priceHistory: [
      { date: "2025-10-15", priceCents: 1099 },
      { date: "2026-11-24", priceCents: 1199 },
    ],
    createdAt: "2025-10-15T12:00:00.000Z",
  },
  {
    id: "sub-prime",
    name: "Amazon Prime",
    priceCents: 13900,
    cycle: "yearly",
    nextRenewal: "2027-02-16",
    status: "cancelled",
    category: "shopping",
    priceHistory: [{ date: "2026-02-16", priceCents: 13900 }],
    createdAt: "2026-02-16T12:00:00.000Z",
  },
];

/** A v4 database, declared exactly as v4's StackedDB declared it. */
async function makeV4Database(name: string) {
  const old = new Dexie(name);
  old.version(1).stores({ plans: "id, createdAt", paymentStatuses: "[planId+index], planId" });
  old.version(2).stores({ paySchedule: "id" });
  old.version(3).stores({ extraPayments: "id, planId" });
  old.version(4).stores({ subscriptions: "id, createdAt" });
  await old.open();
  await old.table("plans").put(plan);
  await old.table("paymentStatuses").put({ planId: plan.id, index: 0, status: "paid", paidAt: "2026-11-27" });
  await old.table("paySchedule").put({
    id: PAY_SCHEDULE_ID,
    frequency: "biweekly",
    nextPayDate: "2026-12-11",
    netPayCents: 115000,
  });
  await old.table("subscriptions").bulkPut(v4Subscriptions);
  old.close();
}

/** Every row of every table, read without the app (no normalizing). */
async function rawDump(name: string) {
  const raw = new Dexie(name);
  await raw.open(); // no declared schema: opens whatever version is there
  const out: Record<string, unknown[]> = {};
  for (const table of raw.tables) out[table.name] = await table.toArray();
  const verno = raw.verno;
  raw.close();
  return { verno, tables: out };
}

describe("opening a v4 database with the v5 schema", () => {
  it("upgrades to v5 and leaves every stored row exactly as it was", async () => {
    const name = fresh("rows");
    await makeV4Database(name);
    const before = await rawDump(name);
    expect(before.verno).toBe(4);

    // Today's StackedDB is v6, which only added two empty tables after v5.
    const db = new StackedDB(name);
    await db.open();
    expect(db.verno).toBe(8);
    db.close();

    const after = await rawDump(name);
    expect(after.verno).toBe(8);
    const { transactions, watchdogDismissals, debts, bills, syncRows, syncState, ...oldTables } = after.tables;
    expect([debts, bills]).toEqual([[], []]); // v7
    expect([syncRows, syncState]).toEqual([[], []]); // v8
    expect(oldTables).toEqual(before.tables);
    expect(transactions).toEqual([]);
    expect(watchdogDismissals).toEqual([]);
    // The old trial is still stored the old way: nothing rewrote it.
    const disney = after.tables.subscriptions.find((s) => (s as StoredSubscription).id === "sub-disney");
    expect(disney).toMatchObject({ status: "trial", trialEnd: "2026-12-07" });
    expect(disney).not.toHaveProperty("isTrial");
  });

  it("reads old rows with the new fields: a status \"trial\" is a trial, the rest aren't", async () => {
    const name = fresh("read");
    await makeV4Database(name);
    const db = new StackedDB(name);
    const { subscriptions, plans, paySchedule } = await readAllData(db);
    expect(plans).toEqual([plan]);
    expect(paySchedule).toEqual({ frequency: "biweekly", nextPayDate: "2026-12-11", netPayCents: 115000 });

    const byId = new Map(subscriptions!.map((s) => [s.id, s]));
    expect(byId.get("sub-disney")).toEqual({
      id: "sub-disney",
      name: "Disney+",
      priceCents: 1399,
      cycle: "monthly",
      nextRenewal: "2026-12-07",
      status: "active",
      isTrial: true,
      trialEndsOn: "2026-12-07",
      priceAfterTrial: 1399,
      category: "streaming",
      notes: "Cancel before the trial ends if done.",
      priceHistory: [{ date: "2026-11-30", priceCents: 1399 }],
      createdAt: "2026-11-30T12:00:00.000Z",
    });
    for (const id of ["sub-netflix", "sub-spotify", "sub-prime"]) {
      const stored = v4Subscriptions.find((s) => s.id === id)!;
      expect(byId.get(id)).toEqual({ ...stored, isTrial: false });
    }
    expect(await getSubscription("sub-max", db)).toMatchObject({ isTrial: true, trialEndsOn: "2026-12-01" });
    db.close();
  });

  it("shows the old trials the new way: badge, top of the list, the bell, the question", async () => {
    const name = fresh("show");
    await makeV4Database(name);
    const db = new StackedDB(name);
    const subs = (await readAllData(db)).subscriptions!;
    const disney = subs.find((s) => s.id === "sub-disney")!;
    expect(subscriptionState(disney, TODAY)).toMatchObject({ tag: "Trial ends in 2 days", tone: "amber" });
    expect(sortSubscriptions(subs, TODAY).map((s) => s.name).slice(0, 2)).toEqual(["Max", "Disney+"]);
    expect(subscriptionAlerts(subs, TODAY).map((a) => a.title)).toEqual([
      "Did you cancel Max?",
      "Disney+ trial ends in 2 days",
      "Spotify Premium went up to $11.99 a month",
    ]);
    db.close();
  });

  it("costs the same as v4 worked it out: same charges, same dates", async () => {
    const name = fresh("money");
    await makeV4Database(name);
    const db = new StackedDB(name);
    const subs = (await readAllData(db)).subscriptions!;
    // Disney+ free until Dec 7; Max ended Dec 1, so it's charging; Netflix
    // charging; Spotify paused; Prime cancelled.
    expect(subs.filter((s) => isBilling(s, TODAY)).map((s) => s.id).sort()).toEqual([
      "sub-max",
      "sub-netflix",
    ]);
    expect(subscriptionTotals(subs, TODAY)).toEqual({
      monthlyCents: 1549 + 999,
      yearlyCents: (1549 + 999) * 12,
      billingCount: 2,
      trialCount: 1,
      trialMonthlyCents: 1399,
    });
    expect(nextChargeDate(subs.find((s) => s.id === "sub-disney")!, TODAY)).toBe("2026-12-07");
    expect(
      upcomingRenewals(subs, TODAY, 31).map((r) => [r.subscription.name, r.date, r.amountCents, r.afterTrial]),
    ).toEqual([
      ["Disney+", "2026-12-07", 1399, true],
      ["Netflix", "2026-12-20", 1549, false],
      ["Max", "2027-01-01", 999, false],
    ]);
    // The plan's payments are the same as before the upgrade.
    const { plans, paymentStatuses, extraPayments } = await readAllData(db);
    expect(paymentsForPlan(plans[0], paymentStatuses, extraPayments).map((p) => p.status)).toEqual([
      "paid",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
    db.close();
  });

  it("is safe to open again, and only a change writes the new fields", async () => {
    const name = fresh("again");
    await makeV4Database(name);
    const first = new StackedDB(name);
    await first.open();
    first.close();
    const second = new StackedDB(name);
    await second.open();
    expect(second.verno).toBe(8);

    // Answering "Did you cancel Max?" with Kept it writes Max the new way;
    // nothing else is touched.
    const max = (await getSubscription("sub-max", second))!;
    await putSubscription(withTrialKept(max), second);
    second.close();
    const { tables } = await rawDump(name);
    const rows = tables.subscriptions as StoredSubscription[];
    expect(rows.find((s) => s.id === "sub-max")).toMatchObject({ status: "active", isTrial: false });
    expect(rows.find((s) => s.id === "sub-max")).not.toHaveProperty("trialEnd");
    for (const old of v4Subscriptions.filter((s) => s.id !== "sub-max")) {
      expect(rows.find((s) => s.id === old.id)).toEqual(old);
    }
  });

  it("exports the old trial in the calendar file with its 2-day reminder", async () => {
    const name = fresh("ics");
    await makeV4Database(name);
    const db = new StackedDB(name);
    const data = await readAllData(db);
    const items = data.plans.map((p) => ({
      plan: p,
      payments: paymentsForPlan(p, data.paymentStatuses, data.extraPayments),
    }));
    const ics = buildCalendar({
      items,
      subscriptions: data.subscriptions!,
      today: TODAY,
      now: new Date("2026-12-05T17:00:00Z"),
    });
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain("UID:trial-sub-disney-20261207@stackedtracker.vercel.app");
    expect(unfolded).toContain("SUMMARY:Trial ends · Disney+ $13.99");
    const event = unfolded.split("BEGIN:VEVENT").find((e) => e.includes("UID:trial-sub-disney"))!;
    expect(event).toContain("DTSTART;VALUE=DATE:20261207");
    expect(event).toContain("TRIGGER:-P1DT15H");
    // Its first charge isn't listed twice.
    expect(unfolded).not.toContain("UID:sub-sub-disney-20261207@");
    db.close();
  });
});

describe("backups from before the trial fields", () => {
  /** A file as v4's Export made it. */
  const v4File = JSON.stringify({
    app: "stacked",
    version: 1,
    exportedAt: "2026-12-01T09:00:00.000Z",
    plans: [plan],
    paymentStatuses: [],
    extraPayments: [],
    paySchedule: null,
    subscriptions: v4Subscriptions,
  });

  it("imports with defaults: no fields is not a trial, status \"trial\" is one", () => {
    const parsed = parseBackup(v4File);
    if (!parsed.ok) throw new Error(parsed.error);
    const byId = new Map(parsed.data.subscriptions!.map((s) => [s.id, s]));
    expect(byId.get("sub-netflix")).toEqual({ ...v4Subscriptions[0], isTrial: false });
    expect(byId.get("sub-disney")).toMatchObject({
      status: "active",
      isTrial: true,
      trialEndsOn: "2026-12-07",
      priceAfterTrial: 1399,
    });
    expect(byId.get("sub-disney")).not.toHaveProperty("trialEnd");
  });

  it("round-trips with the fields: export, import, export again changes nothing", async () => {
    const parsed = parseBackup(v4File);
    if (!parsed.ok) throw new Error(parsed.error);
    const db = new StackedDB(fresh("roundtrip"));
    await replaceAllData(parsed.data, db);
    const exported = await readAllData(db);
    const file = serializeBackup(buildBackupFile(exported, "2026-12-05T17:00:00.000Z"));
    const json = JSON.parse(file);
    expect(json.subscriptions.find((s: StoredSubscription) => s.id === "sub-disney")).toMatchObject({
      isTrial: true,
      trialEndsOn: "2026-12-07",
      priceAfterTrial: 1399,
    });
    expect(json.subscriptions.find((s: StoredSubscription) => s.id === "sub-netflix").isTrial).toBe(false);
    const again = parseBackup(file);
    if (!again.ok) throw new Error(again.error);
    expect(again.data).toEqual(exported);
    db.close();
  });

  it("says what's wrong with a bad trial instead of guessing", () => {
    const withSub = (s: Record<string, unknown>) =>
      parseBackup(
        JSON.stringify({
          app: "stacked",
          version: 1,
          exportedAt: "2026-12-01T09:00:00.000Z",
          plans: [],
          paymentStatuses: [],
          paySchedule: null,
          subscriptions: [{ ...v4Subscriptions[0], ...s }],
        }),
      );
    expect(withSub({ isTrial: "yes" })).toMatchObject({
      ok: false,
      error: expect.stringContaining("invalid free trial setting"),
    });
    expect(withSub({ isTrial: true })).toMatchObject({
      ok: false,
      error: expect.stringContaining("a trial with no end date"),
    });
    expect(withSub({ isTrial: true, trialEndsOn: "2026-12-07", priceAfterTrial: 999 })).toMatchObject({
      ok: false,
      error: expect.stringContaining("price after the trial doesn't match"),
    });
    expect(withSub({ isTrial: true, trialEndsOn: "Dec 7" })).toMatchObject({ ok: false });
    // A trial with everything right, and a regular one with stray nulls.
    expect(withSub({ isTrial: true, trialEndsOn: "2026-12-07", priceAfterTrial: 1549 })).toMatchObject({ ok: true });
    expect(withSub({ isTrial: false, trialEndsOn: null, priceAfterTrial: null })).toMatchObject({ ok: true });
  });
});
