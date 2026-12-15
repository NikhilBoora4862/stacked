import { describe, expect, it } from "vitest";
import {
  backupFileName,
  buildBackupFile,
  importConfirmation,
  keepsSubscriptions,
  KEEPS_SUBSCRIPTIONS_NOTE,
  MAX_BACKUP_BYTES,
  parseBackup,
  serializeBackup,
  summarize,
  type BackupData,
} from "@/lib/backup";
import type { Plan, Subscription } from "@/lib/types";

function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: "a",
    provider: "afterpay",
    merchant: "Nike",
    purchaseCents: 10000,
    planType: "pay_in_4",
    startDate: "2026-11-01",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    createdAt: "2026-11-01T12:00:00.000Z",
    ...overrides,
  };
}

const data: BackupData = {
  plans: [
    plan(),
    plan({
      id: "b",
      provider: "affirm",
      merchant: "Apple",
      planType: "monthly",
      installmentCount: 12,
      aprPercent: 15,
      firstPaymentAtPurchase: false,
      notes: "Laptop",
    }),
  ],
  paymentStatuses: [
    { planId: "a", index: 0, status: "paid", paidAt: "2026-11-01" },
    { planId: "b", index: 0, status: "missed" },
  ],
  extraPayments: [
    {
      id: "x1",
      planId: "a",
      kind: "extra",
      amountCents: 3000,
      date: "2026-11-10",
      allocations: [
        { index: 3, cents: 2500 },
        { index: 2, cents: 500 },
      ],
      createdAt: "2026-11-10T18:00:00.000Z",
    },
  ],
  paySchedule: {
    frequency: "biweekly",
    nextPayDate: "2026-12-04",
    netPayCents: 110000,
  },
  subscriptions: [subscription()],
};

function subscription(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: "s1",
    name: "Spotify Premium",
    priceCents: 1199,
    cycle: "monthly",
    nextRenewal: "2026-12-15",
    status: "active",
    isTrial: false,
    category: "music",
    notes: "Family plan",
    priceHistory: [
      { date: "2025-10-01", priceCents: 1099 },
      { date: "2026-11-20", priceCents: 1199 },
    ],
    createdAt: "2025-10-01T12:00:00.000Z",
    ...overrides,
  };
}

const EXPORTED_AT = "2026-11-30T18:00:00.000Z";
const file = () =>
  JSON.parse(serializeBackup(buildBackupFile(data, EXPORTED_AT)));
const parse = (obj: unknown) => parseBackup(JSON.stringify(obj));

function expectError(obj: unknown, message: RegExp) {
  const r = parse(obj);
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error).toMatch(message);
}

describe("export", () => {
  it("names the file by date", () => {
    expect(backupFileName("2026-11-30")).toBe("stacked-backup-2026-11-30.json");
  });

  it("tags the file with app and version", () => {
    expect(file()).toMatchObject({
      app: "stacked",
      version: 1,
      exportedAt: EXPORTED_AT,
    });
  });

  it("summarizes what's stored", () => {
    expect(summarize(data)).toBe(
      "2 plans, 1 subscription and a pay schedule",
    );
    expect(summarize({ ...data, subscriptions: [] })).toBe(
      "2 plans and a pay schedule",
    );
    expect(
      summarize({ ...data, plans: [plan()], paySchedule: null, subscriptions: undefined }),
    ).toBe("1 plan");
    expect(
      summarize({
        ...data,
        paySchedule: null,
        subscriptions: [subscription(), subscription({ id: "s2" })],
      }),
    ).toBe("2 plans and 2 subscriptions");
  });
});

describe("parseBackup", () => {
  it("round-trips an export", () => {
    expect(parse(file())).toEqual({
      ok: true,
      data,
      summary: {
        planCount: 2,
        subscriptionCount: 1,
        transactionCount: 0,
        hasPaySchedule: true,
        exportedOn: "2026-11-30",
      },
    });
  });

  it("accepts a backup without a pay schedule or plans", () => {
    const r = parse({
      ...file(),
      plans: [],
      paymentStatuses: [],
      extraPayments: [],
      paySchedule: null,
    });
    expect(r).toMatchObject({
      ok: true,
      data: { plans: [], paymentStatuses: [], paySchedule: null },
    });
  });

  it("imports files made before extra payments existed", () => {
    const f = file();
    delete f.extraPayments;
    const r = parse(f);
    expect(r).toMatchObject({ ok: true, data: { extraPayments: [] } });
  });

  it("imports files made before subscriptions existed", () => {
    const f = file();
    delete f.subscriptions;
    const r = parse(f);
    expect(r).toMatchObject({
      ok: true,
      data: { plans: data.plans },
      summary: { subscriptionCount: 0 },
    });
    // No section stays no section, so the import keeps the user's own.
    if (!r.ok) throw new Error(r.error);
    expect("subscriptions" in r.data).toBe(false);
    expect(keepsSubscriptions(r.data)).toBe(true);
  });

  it("keeps an empty subscriptions section, which replaces them", () => {
    const r = parse({ ...file(), subscriptions: [] });
    if (!r.ok) throw new Error(r.error);
    expect(r.data.subscriptions).toEqual([]);
    expect(keepsSubscriptions(r.data)).toBe(false);
  });

  it("rejects a subscription with a bad cycle, status, price or date", () => {
    const withSub = (s: unknown) => ({ ...file(), subscriptions: [s] });
    expectError(withSub({ ...subscription(), cycle: "daily" }), /Subscription 1 has an unknown billing cycle/);
    expectError(withSub({ ...subscription(), status: "gone" }), /unknown status/);
    expectError(withSub({ ...subscription(), priceCents: 0 }), /invalid price/);
    expectError(withSub({ ...subscription(), priceCents: 12.5 }), /invalid price/);
    expectError(withSub({ ...subscription(), nextRenewal: "2026-02-30" }), /invalid renewal date/);
    expectError(withSub({ ...subscription(), name: " " }), /invalid name/);
    expectError(withSub({ ...subscription(), priceHistory: "no" }), /invalid price history/);
    expectError(withSub("Netflix"), /isn't a valid subscription/);
    expectError({ ...file(), subscriptions: {} }, /subscriptions aren't valid/);
  });

  it("rejects a trial with no end date, and a price that isn't the history's last", () => {
    const withSub = (s: unknown) => ({ ...file(), subscriptions: [s] });
    expectError(withSub({ ...subscription(), status: "trial" }), /trial with no end date/);
    expectError(withSub({ ...subscription(), priceCents: 999 }), /doesn't match its price history/);
  });

  it("rejects two subscriptions with the same id", () => {
    expectError(
      { ...file(), subscriptions: [subscription(), subscription()] },
      /two subscriptions with the same id/,
    );
  });

  it("fills in a missing price history, sorts one out of order, and maps an unknown category to Other", () => {
    const r = parse({
      ...file(),
      subscriptions: [
        { ...subscription({ id: "a" }), priceHistory: [], category: "pets" },
        {
          ...subscription({ id: "b" }),
          priceHistory: [
            { date: "2026-11-20", priceCents: 1199 },
            { date: "2025-10-01", priceCents: 1099 },
          ],
        },
      ],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const [a, b] = r.data.subscriptions!;
    expect(a.priceHistory).toEqual([{ date: "2026-12-15", priceCents: 1199 }]);
    expect(a.category).toBe("other");
    expect(b.priceHistory.map((p) => p.date)).toEqual(["2025-10-01", "2026-11-20"]);
  });

  it("rejects an extra payment whose parts don't add up", () => {
    const f = file();
    f.extraPayments[0].amountCents = 3001;
    expectError(f, /Extra payment 1 doesn't add up/);
  });

  it("rejects an extra payment for a missing plan or payment", () => {
    const f = file();
    f.extraPayments[0].planId = "zzz";
    expectError(f, /Extra payment 1 refers to a plan/);
    const g = file();
    g.extraPayments[0].allocations[0].index = 4;
    expectError(g, /Extra payment 1 refers to a payment/);
  });

  it("drops unknown properties", () => {
    const f = file();
    f.plans[0].evil = "<script>";
    const r = parse(f);
    expect(r.ok && Object.keys(r.data.plans[0])).not.toContain("evil");
  });

  it("rejects non-JSON and oversized files", () => {
    expect(parseBackup("not json")).toEqual({
      ok: false,
      error: "That file isn't valid JSON.",
    });
    expect(parseBackup(" ".repeat(MAX_BACKUP_BYTES + 1)).ok).toBe(false);
  });

  it("rejects files from other apps or versions", () => {
    expectError({ ...file(), app: "other" }, /isn't a Stacked backup/);
    expectError([1, 2], /isn't a Stacked backup/);
    expectError({ ...file(), version: 2 }, /different version/);
    expectError({ ...file(), plans: undefined }, /missing its plans/);
  });

  it.each([
    ["provider", { provider: "venmo" }, /unknown provider/],
    ["plan type", { planType: "weekly" }, /unknown plan type/],
    ["float cents", { purchaseCents: 10.5 }, /purchase amount/],
    ["negative cents", { purchaseCents: -100 }, /purchase amount/],
    ["bad date", { startDate: "2026-02-30" }, /start date/],
    // Payments would land in year 10000, which can't be shown.
    ["far-future date", { startDate: "9999-12-25" }, /start date/],
    ["pre-2000 date", { startDate: "1999-12-31" }, /start date/],
    ["empty merchant", { merchant: " " }, /store name/],
    ["pay in 4 with 3 payments", { installmentCount: 3 }, /payment schedule/],
    ["APR over 100", { aprPercent: 150 }, /APR/],
    [
      "non-boolean flag",
      { firstPaymentAtPurchase: "yes" },
      /firstPaymentAtPurchase/,
    ],
  ])("rejects a plan with a bad %s", (_, patch, message) => {
    const f = file();
    Object.assign(f.plans[0], patch);
    expectError(f, message);
  });

  it("rejects duplicate plan ids", () => {
    const f = file();
    f.plans[1].id = "a";
    expectError(f, /same id/);
  });

  it.each([
    ["unknown plan", { planId: "zzz" }, /plan that isn't in the file/],
    ["index past the end", { index: 4 }, /doesn't exist/],
    ["negative index", { index: -1 }, /doesn't exist/],
    ["unknown status", { status: "upcoming" }, /unknown status/],
    ["bad paid date", { paidAt: "yesterday" }, /paid date/],
  ])("rejects a status with %s", (_, patch, message) => {
    const f = file();
    Object.assign(f.paymentStatuses[0], patch);
    expectError(f, message);
  });

  it("rejects the same payment listed twice", () => {
    const f = file();
    f.paymentStatuses.push({ planId: "a", index: 0, status: "missed" });
    expectError(f, /same payment twice/);
  });

  it.each([
    ["frequency", { frequency: "daily" }, /unknown frequency/],
    ["take-home", { netPayCents: 0 }, /take-home/],
    ["payday", { nextPayDate: "12/04/2026" }, /next payday/],
    ["far-future payday", { nextPayDate: "9999-12-31" }, /next payday/],
  ])("rejects a pay schedule with a bad %s", (_, patch, message) => {
    const f = file();
    Object.assign(f.paySchedule, patch);
    expectError(f, message);
  });
});

describe("import confirmation", () => {
  const TODAY = "2026-12-03";
  const old: BackupData = { plans: [plan()], paymentStatuses: [], paySchedule: null };

  it("says subscriptions stay, and leaves them out of what's replaced, for a backup without them", () => {
    expect(importConfirmation(data, old, "2026-11-30", TODAY)).toEqual({
      text:
        "Your 2 plans and a pay schedule will be replaced with 1 plan from a backup made Nov 30. " +
        "You can undo it for a few seconds afterwards; export first if you want to keep a copy.",
      note: "This backup doesn't include subscriptions. Yours will stay as they are.",
    });
    expect(KEEPS_SUBSCRIPTIONS_NOTE).toBe(
      "This backup doesn't include subscriptions. Yours will stay as they are.",
    );
  });

  it("has no note when the backup has a subscriptions section, even an empty one", () => {
    const withSubs = importConfirmation(data, data, null, TODAY);
    expect(withSubs.note).toBeNull();
    expect(withSubs.text).toMatch(
      /^Your 2 plans, 1 subscription and a pay schedule will be replaced with 2 plans, 1 subscription and a pay schedule from this backup\./,
    );
    const empty = importConfirmation(data, { ...old, subscriptions: [] }, null, TODAY);
    expect(empty.note).toBeNull();
    expect(empty.text).toMatch(/^Your 2 plans, 1 subscription and a pay schedule will be replaced/);
  });

  it("says it will load, when only subscriptions are stored and they're kept", () => {
    const onlySubs: BackupData = {
      plans: [],
      paymentStatuses: [],
      paySchedule: null,
      subscriptions: [subscription()],
    };
    const c = importConfirmation(onlySubs, old, null, TODAY);
    expect(c.text).toMatch(/^This will load 1 plan from this backup\./);
    expect(c.note).toBe(KEEPS_SUBSCRIPTIONS_NOTE);
  });
});
