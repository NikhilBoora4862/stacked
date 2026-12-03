import { describe, expect, it } from "vitest";
import {
  backupFileName,
  buildBackupFile,
  MAX_BACKUP_BYTES,
  parseBackup,
  serializeBackup,
  summarize,
  type BackupData,
} from "@/lib/backup";
import type { Plan } from "@/lib/types";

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
};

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
    expect(summarize(data)).toBe("2 plans and a pay schedule");
    expect(summarize({ ...data, plans: [plan()], paySchedule: null })).toBe(
      "1 plan",
    );
  });
});

describe("parseBackup", () => {
  it("round-trips an export", () => {
    expect(parse(file())).toEqual({
      ok: true,
      data,
      summary: { planCount: 2, hasPaySchedule: true, exportedOn: "2026-11-30" },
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
