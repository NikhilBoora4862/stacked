import { describe, expect, it } from "vitest";
import {
  applyPlanType,
  applyProviderPreset,
  centsToDollarInput,
  defaultFormValues,
  parseDollarsToCents,
  planToFormValues,
  PROVIDERS,
  validatePlanForm,
  type PlanFormValues,
} from "@/lib/plan-form";
import { buildBackupFile, parseBackup, serializeBackup } from "@/lib/backup";
import { generatePayments } from "@/lib/schedule";

const meta = { id: "new-id", createdAt: "2026-03-06T12:00:00.000Z" };
const TODAY = "2026-03-06";

function values(overrides: Partial<PlanFormValues> = {}): PlanFormValues {
  return {
    ...defaultFormValues("2026-03-06"),
    merchant: "Nike",
    amount: "129.99",
    ...overrides,
  };
}

describe("presets", () => {
  it("defaults to Afterpay pay-in-4 with first payment at purchase", () => {
    expect(defaultFormValues("2026-03-06")).toMatchObject({
      provider: "afterpay",
      planType: "pay_in_4",
      installmentCount: "4",
      firstPaymentAtPurchase: true,
      startDate: "2026-03-06",
    });
  });

  it.each(["afterpay", "klarna", "paypal", "sezzle", "zip", "other"] as const)(
    "%s presets to pay-in-4",
    (provider) => {
      expect(applyProviderPreset(values(), provider)).toMatchObject({
        provider,
        planType: "pay_in_4",
        installmentCount: "4",
        firstPaymentAtPurchase: true,
      });
    },
  );

  it("Affirm presets to 12 monthly payments at 0% APR", () => {
    expect(applyProviderPreset(values(), "affirm")).toMatchObject({
      planType: "monthly",
      installmentCount: "12",
      apr: "0",
      firstPaymentAtPurchase: false,
    });
  });

  it("every provider has a preset", () => {
    for (const { value } of PROVIDERS) {
      expect(() => applyProviderPreset(values(), value)).not.toThrow();
    }
  });

  it("changing plan type resets dependent fields", () => {
    expect(applyPlanType(values(), "pay_in_30")).toMatchObject({
      planType: "pay_in_30",
      installmentCount: "1",
      firstPaymentAtPurchase: false,
      apr: "",
    });
    expect(applyPlanType(values(), "monthly")).toMatchObject({
      installmentCount: "12",
      apr: "0",
    });
    // Keeps merchant/amount the user already typed.
    expect(applyPlanType(values(), "monthly").merchant).toBe("Nike");
  });
});

describe("parseDollarsToCents", () => {
  it.each([
    ["10", 1000],
    ["10.5", 1050],
    ["10.05", 1005],
    [".99", 99],
    ["0.01", 1],
    ["1,234.56", 123456],
    ["$45", 4500],
    ["  12.30 ", 1230],
    ["10.", 1000],
    ["0", 0],
  ])("%j → %i", (input, cents) => {
    expect(parseDollarsToCents(input)).toBe(cents);
  });

  it.each(["", ".", "10.005", "-1", "abc", "1e3", "12.3.4", "$"])(
    "%j → null",
    (input) => {
      expect(parseDollarsToCents(input)).toBeNull();
    },
  );

  it("never produces float artifacts", () => {
    // 0.1 + 0.2 style bugs: 19.99 * 100 = 1998.9999999999998 in floats.
    expect(parseDollarsToCents("19.99")).toBe(1999);
    expect(parseDollarsToCents("1.15")).toBe(115);
  });

  it("round-trips with centsToDollarInput", () => {
    for (const cents of [1, 99, 100, 1999, 123456, 10003]) {
      expect(parseDollarsToCents(centsToDollarInput(cents))).toBe(cents);
    }
    expect(centsToDollarInput(5)).toBe("0.05");
    expect(centsToDollarInput(123450)).toBe("1234.50");
  });
});

describe("validatePlanForm", () => {
  it("builds a pay-in-4 plan", () => {
    const r = validatePlanForm(values({ notes: "  gift  " }), meta, TODAY);
    expect(r).toEqual({
      ok: true,
      plan: {
        id: "new-id",
        provider: "afterpay",
        merchant: "Nike",
        purchaseCents: 12999,
        planType: "pay_in_4",
        startDate: "2026-03-06",
        installmentCount: 4,
        firstPaymentAtPurchase: true,
        notes: "gift",
        createdAt: meta.createdAt,
      },
    });
  });

  it("builds a monthly plan with APR", () => {
    const r = validatePlanForm(
      applyProviderPreset(values({ amount: "1000" }), "affirm"),
      meta,
      TODAY,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan).toMatchObject({
      planType: "monthly",
      installmentCount: 12,
      aprPercent: 0,
    });

    const r2 = validatePlanForm(
      { ...applyProviderPreset(values(), "affirm"), apr: "29.99%", installmentCount: "6" },
      meta,
      TODAY,
    );
    expect(r2.ok && r2.plan.aprPercent).toBe(29.99);
    expect(r2.ok && r2.plan.installmentCount).toBe(6);
  });

  it("forces the right count and flags for locked plan types", () => {
    const r = validatePlanForm(
      { ...values(), planType: "pay_in_30", installmentCount: "9", firstPaymentAtPurchase: true },
      meta,
      TODAY,
    );
    expect(r.ok && r.plan).toMatchObject({
      installmentCount: 1,
      firstPaymentAtPurchase: false,
    });
    expect(r.ok && "aprPercent" in r.plan).toBe(false);
  });

  it("reports an error per invalid field", () => {
    const r = validatePlanForm(
      {
        ...applyProviderPreset(values(), "affirm"),
        merchant: "  ",
        amount: "12.345",
        startDate: "2026-02-30",
        installmentCount: "60",
        apr: "150",
      },
      meta,
      TODAY,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors).sort()).toEqual([
      "amount",
      "apr",
      "installmentCount",
      "merchant",
      "startDate",
    ]);
  });

  it.each([
    ["", "Enter the purchase amount."],
    ["0", "Amount must be more than $0."],
    ["abc", "Enter an amount like 129.99."],
    ["2000000", "That amount looks too large."],
  ])("amount %j → %s", (amount, message) => {
    const r = validatePlanForm(values({ amount }), meta, TODAY);
    expect(!r.ok && r.errors.amount).toBe(message);
  });

  it.each([
    ["9999-12-25", "Pick a date within the next year."],
    ["2027-03-07", "Pick a date within the next year."],
    ["1999-12-31", "Pick a date in 2000 or later."],
    ["", "Pick a purchase date."],
  ])("purchase date %j → %s", (startDate, message) => {
    const r = validatePlanForm(values({ startDate }), meta, TODAY);
    expect(!r.ok && r.errors.startDate).toBe(message);
  });

  it("accepts a purchase date a year ahead or years back", () => {
    for (const startDate of ["2027-03-06", "2000-01-01", "2020-02-29"]) {
      expect(validatePlanForm(values({ startDate }), meta, TODAY).ok).toBe(true);
    }
  });

  describe("the one-year limit is on the purchase date only", () => {
    const monthly = (startDate: string, installmentCount: string) => ({
      ...applyProviderPreset(values(), "affirm"),
      amount: "2400",
      startDate,
      installmentCount,
    });

    it("saves a 24-month plan starting next month, with every payment", () => {
      const r = validatePlanForm(monthly("2026-04-06", "24"), meta, TODAY);
      if (!r.ok) throw new Error(JSON.stringify(r.errors));
      const dues = generatePayments(r.plan).map((p) => p.dueDate);
      expect(dues).toHaveLength(24);
      expect(dues[0]).toBe("2026-05-06");
      expect(dues.at(-1)).toBe("2028-04-06"); // two years past "today"
      expect(new Set(dues).size).toBe(24);
    });

    it("saves 48 months from the latest allowed date, and its backup imports", () => {
      const r = validatePlanForm(monthly("2027-03-06", "48"), meta, TODAY);
      if (!r.ok) throw new Error(JSON.stringify(r.errors));
      expect(generatePayments(r.plan).at(-1)?.dueDate).toBe("2031-03-06");
      const raw = serializeBackup(
        buildBackupFile(
          { plans: [r.plan], paymentStatuses: [], paySchedule: null },
          "2026-03-06T12:00:00.000Z",
        ),
      );
      expect(parseBackup(raw).ok).toBe(true);
    });
  });

  it("needs at least a cent per payment", () => {
    expect(validatePlanForm(values({ amount: "0.03" }), meta, TODAY)).toMatchObject({
      ok: false,
      errors: { amount: "That's too small to split into 4 payments." },
    });
    expect(validatePlanForm(values({ amount: "0.04" }), meta, TODAY).ok).toBe(true);
    const monthly = { ...applyProviderPreset(values(), "affirm"), amount: "0.11" };
    expect(validatePlanForm(monthly, meta, TODAY)).toMatchObject({
      ok: false,
      errors: { amount: "That's too small to split into 12 payments." },
    });
    const payIn30 = { ...applyPlanType(values(), "pay_in_30"), amount: "0.01" };
    expect(validatePlanForm(payIn30, meta, TODAY).ok).toBe(true);
  });

  it.each(["2", "49", "6.5", "x"])("rejects %j months", (installmentCount) => {
    const r = validatePlanForm(
      { ...applyProviderPreset(values(), "affirm"), installmentCount },
      meta,
      TODAY,
    );
    expect(!r.ok && r.errors.installmentCount).toBeTruthy();
  });

  it("treats a blank APR as 0%", () => {
    const r = validatePlanForm({ ...applyProviderPreset(values(), "affirm"), apr: "" }, meta, TODAY);
    expect(r.ok && r.plan.aprPercent).toBe(0);
  });

  it("edit round-trip keeps id and createdAt", () => {
    const first = validatePlanForm(applyProviderPreset(values(), "affirm"), meta, TODAY);
    if (!first.ok) throw new Error("expected ok");
    const editMeta = { id: first.plan.id, createdAt: first.plan.createdAt };
    const again = validatePlanForm(planToFormValues(first.plan), editMeta, TODAY);
    expect(again).toEqual(first);
  });
});
