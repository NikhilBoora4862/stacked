import { describe, expect, it } from "vitest";
import {
  buildDashboard,
  overdueCount,
  owedByProvider,
  STACKED_WEEKS_HORIZON,
  stackedWeekLabel,
} from "@/lib/dashboard";
import { demoItems } from "@/lib/demo";
import { generatePayments } from "@/lib/schedule";
import type { Payment, PaymentStatus, Plan } from "@/lib/types";

// Monday. Its week starts Sunday 2026-11-29.
const TODAY = "2026-11-30";
const THIS_WEEK = "2026-11-29";

function plan(id: string, overrides: Partial<Plan> = {}): Plan {
  return {
    id,
    provider: "afterpay",
    merchant: `Store ${id}`,
    purchaseCents: 10000,
    planType: "pay_in_4",
    startDate: "2026-11-01",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    createdAt: "2026-11-01T12:00:00.000Z",
    ...overrides,
  };
}

function pay(
  planId: string,
  index: number,
  dueDate: string,
  amountCents: number,
  status: PaymentStatus = "upcoming",
): Payment {
  return { id: `${planId}-${index}`, planId, dueDate, amountCents, status };
}

/** A plan whose payments are given explicitly. */
function item(p: Plan, payments: Payment[]) {
  return { plan: p, payments };
}

describe("buildDashboard", () => {
  it("handles no plans", () => {
    const d = buildDashboard([], TODAY);
    expect(d).toEqual({
      totalOwedCents: 0,
      overdueCents: 0,
      overdue: [],
      dueSoon: [],
      nextPayment: undefined,
      activePlanCount: 0,
      stackedWeeks: [],
    });
  });

  it("treats an all-paid plan as owing nothing and not active", () => {
    const d = buildDashboard(
      [
        item(plan("a"), [
          pay("a", 0, "2026-11-01", 2500, "paid"),
          pay("a", 1, "2026-12-01", 2500, "paid"),
        ]),
      ],
      TODAY,
    );
    expect(d.totalOwedCents).toBe(0);
    expect(d.activePlanCount).toBe(0);
    expect(d.dueSoon).toEqual([]);
    expect(d.nextPayment).toBeUndefined();
  });

  it("counts past-due upcoming and missed payments as overdue and in the total", () => {
    const d = buildDashboard(
      [
        item(plan("a"), [
          pay("a", 0, "2026-11-01", 2500, "paid"),
          pay("a", 1, "2026-11-15", 2500), // past due
          pay("a", 2, "2026-11-20", 2500, "missed"),
          pay("a", 3, "2026-12-10", 2500),
        ]),
      ],
      TODAY,
    );
    expect(d.overdueCents).toBe(5000);
    expect(d.totalOwedCents).toBe(7500);
    expect(d.activePlanCount).toBe(1);
  });

  it("uses a 14-day window: today through today + 13", () => {
    const d = buildDashboard(
      [
        item(plan("a"), [
          pay("a", 0, "2026-11-29", 100), // yesterday: overdue, not due soon
          pay("a", 1, "2026-11-30", 200), // today
          pay("a", 2, "2026-12-13", 300), // day 13
          pay("a", 3, "2026-12-14", 400), // day 14: outside
        ]),
      ],
      TODAY,
    );
    expect(d.dueSoon.map((r) => r.payment.dueDate)).toEqual([
      "2026-11-30",
      "2026-12-13",
    ]);
  });

  it("excludes paid payments from due soon", () => {
    const d = buildDashboard(
      [
        item(plan("a"), [
          pay("a", 0, "2026-12-01", 100, "paid"),
          pay("a", 1, "2026-12-02", 200),
        ]),
      ],
      TODAY,
    );
    expect(d.dueSoon.map((r) => r.payment.id)).toEqual(["a-1"]);
  });

  it("sorts due soon across plans by date then merchant, with plan details attached", () => {
    const d = buildDashboard(
      [
        item(plan("a", { merchant: "Zara", provider: "klarna" }), [
          pay("a", 0, "2026-12-05", 100),
        ]),
        item(plan("b", { merchant: "Amazon", provider: "affirm" }), [
          pay("b", 0, "2026-12-05", 200),
          pay("b", 1, "2026-12-01", 300),
        ]),
      ],
      TODAY,
    );
    expect(
      d.dueSoon.map((r) => [r.payment.dueDate, r.merchant, r.provider, r.planId]),
    ).toEqual([
      ["2026-12-01", "Amazon", "affirm", "b"],
      ["2026-12-05", "Amazon", "affirm", "b"],
      ["2026-12-05", "Zara", "klarna", "a"],
    ]);
    expect(d.nextPayment?.payment.id).toBe("b-1");
  });

  it("finds the next payment beyond the 14-day window", () => {
    const d = buildDashboard(
      [item(plan("a"), [pay("a", 0, "2027-02-01", 100)])],
      TODAY,
    );
    expect(d.dueSoon).toEqual([]);
    expect(d.nextPayment?.payment.dueDate).toBe("2027-02-01");
  });

  describe("overdue list", () => {
    const d = buildDashboard(
      [
        item(plan("a", { merchant: "Nike" }), [
          pay("a", 0, "2026-11-01", 2500, "paid"),
          pay("a", 1, "2026-11-20", 2500, "missed"),
          pay("a", 2, "2026-11-30", 2500), // due today: not overdue
        ]),
        item(plan("b", { merchant: "Apple" }), [
          pay("b", 0, "2026-11-10", 1000),
          pay("b", 1, "2026-11-20", 1000),
        ]),
      ],
      TODAY,
    );

    it("includes past-due upcoming and missed, excludes paid and due today", () => {
      expect(d.overdue.map((r) => r.payment.id)).toEqual(["b-0", "b-1", "a-1"]);
    });

    it("is sorted oldest first, then by merchant", () => {
      expect(d.overdue.map((r) => [r.payment.dueDate, r.merchant])).toEqual([
        ["2026-11-10", "Apple"],
        ["2026-11-20", "Apple"],
        ["2026-11-20", "Nike"],
      ]);
    });

    it("sums to overdueCents", () => {
      const sum = d.overdue.reduce((s, r) => s + r.payment.amountCents, 0);
      expect(sum).toBe(d.overdueCents);
      expect(sum).toBe(4500);
    });

    it("is empty when nothing is overdue", () => {
      const clean = buildDashboard(
        [item(plan("a"), [pay("a", 0, "2026-12-01", 100)])],
        TODAY,
      );
      expect(clean.overdue).toEqual([]);
      expect(clean.overdueCents).toBe(0);
    });
  });

  describe("stacked weeks", () => {
    it("drops weeks that already ended and keeps the current week", () => {
      const d = buildDashboard(
        [
          item(plan("a"), [
            pay("a", 0, "2026-11-16", 100, "missed"), // week of Nov 15
            pay("a", 1, "2026-11-18", 100, "missed"),
            pay("a", 2, "2026-11-29", 100, "missed"), // this week (Sunday)
            pay("a", 3, "2026-12-03", 100),
          ]),
        ],
        TODAY,
      );
      expect(d.stackedWeeks.map((w) => w.weekStart)).toEqual([THIS_WEEK]);
    });

    it(`limits warnings to ${STACKED_WEEKS_HORIZON} weeks (this week + 7)`, () => {
      const d = buildDashboard(
        [
          item(plan("a"), [
            pay("a", 0, "2027-01-17", 100), // week starting this week + 49 days
            pay("a", 1, "2027-01-18", 100),
            pay("a", 2, "2027-01-24", 100), // week starting this week + 56 days
            pay("a", 3, "2027-01-25", 100),
          ]),
        ],
        TODAY,
      );
      expect(d.stackedWeeks.map((w) => w.weekStart)).toEqual(["2027-01-17"]);
    });

    it("doesn't warn every month for years for two same-week monthly plans", () => {
      const monthly = (id: string) =>
        plan(id, {
          planType: "monthly",
          installmentCount: 12,
          startDate: "2026-11-15",
          firstPaymentAtPurchase: false,
          aprPercent: 0,
        });
      const items = ["a", "b"].map((id) => {
        const p = monthly(id);
        return item(p, generatePayments(p));
      });
      const d = buildDashboard(items, TODAY);
      // Dec 15 (week of Dec 13) and Jan 15 (week of Jan 10); Feb onward is out.
      expect(d.stackedWeeks.map((w) => w.weekStart)).toEqual([
        "2026-12-13",
        "2027-01-10",
      ]);
    });

    it("attaches a plain-English label", () => {
      const d = buildDashboard(
        [
          item(plan("a"), [
            pay("a", 0, "2026-12-14", 5000),
            pay("a", 1, "2026-12-15", 3750),
            pay("a", 2, "2026-12-19", 2500),
          ]),
        ],
        TODAY,
      );
      expect(d.stackedWeeks.map((w) => w.label)).toEqual([
        "Week of Dec 13: 3 payments, $112.50",
      ]);
    });
  });
});

describe("stackedWeekLabel", () => {
  const week = (weekStart: string, amounts: number[]) => ({
    weekStart,
    payments: amounts.map((a, i) => pay("a", i, weekStart, a)),
    totalCents: amounts.reduce((s, a) => s + a, 0),
  });

  it("uses the singular for one payment", () => {
    expect(stackedWeekLabel(week("2026-12-06", [1999]), TODAY)).toBe(
      "Week of Dec 6: 1 payment, $19.99",
    );
  });

  it("adds the year when the week is in a different year", () => {
    expect(stackedWeekLabel(week("2027-01-10", [1000, 1000]), TODAY)).toBe(
      "Week of Jan 10, 2027: 2 payments, $20.00",
    );
  });
});

describe("owedByProvider", () => {
  it("is empty with no plans", () => {
    expect(owedByProvider([])).toEqual([]);
  });

  it("sums unpaid payments per provider across plans, largest first", () => {
    const result = owedByProvider([
      item(plan("a", { provider: "afterpay" }), [
        pay("a", 0, "2026-12-01", 2500),
        pay("a", 1, "2026-12-15", 2500),
      ]),
      item(plan("b", { provider: "klarna" }), [
        pay("b", 0, "2026-12-03", 10000),
      ]),
      item(plan("c", { provider: "afterpay" }), [
        pay("c", 0, "2026-12-05", 1001),
      ]),
    ]);
    expect(result.map((r) => [r.provider, r.cents])).toEqual([
      ["klarna", 10000],
      ["afterpay", 6001],
    ]);
  });

  it("excludes paid payments and includes missed ones", () => {
    const result = owedByProvider([
      item(plan("a", { provider: "zip" }), [
        pay("a", 0, "2026-11-01", 2500, "paid"),
        pay("a", 1, "2026-11-15", 2500, "missed"),
        pay("a", 2, "2026-12-15", 2500),
      ]),
    ]);
    expect(result).toEqual([{ provider: "zip", cents: 5000, percent: 100 }]);
  });

  it("leaves out a provider whose plans are fully paid off", () => {
    const result = owedByProvider([
      item(plan("a", { provider: "affirm" }), [
        pay("a", 0, "2026-11-01", 5000, "paid"),
        pay("a", 1, "2026-12-01", 5000, "paid"),
      ]),
      item(plan("b", { provider: "sezzle" }), [
        pay("b", 0, "2026-12-01", 4000),
      ]),
    ]);
    expect(result.map((r) => r.provider)).toEqual(["sezzle"]);
  });

  it("is empty when everything is paid", () => {
    expect(
      owedByProvider([
        item(plan("a"), [pay("a", 0, "2026-11-01", 2500, "paid")]),
      ]),
    ).toEqual([]);
  });

  it("gives unrounded percents that sum to 100", () => {
    const result = owedByProvider([
      item(plan("a", { provider: "afterpay" }), [pay("a", 0, "2026-12-01", 1)]),
      item(plan("b", { provider: "klarna" }), [pay("b", 0, "2026-12-01", 1)]),
      item(plan("c", { provider: "paypal" }), [pay("c", 0, "2026-12-01", 1)]),
    ]);
    for (const r of result) expect(r.percent).toBeCloseTo(100 / 3, 10);
    expect(result.reduce((sum, r) => sum + r.percent, 0)).toBeCloseTo(100, 10);
  });

  it("breaks ties in provider list order", () => {
    const result = owedByProvider([
      item(plan("a", { provider: "other" }), [pay("a", 0, "2026-12-01", 500)]),
      item(plan("b", { provider: "klarna" }), [pay("b", 0, "2026-12-01", 500)]),
      item(plan("c", { provider: "afterpay" }), [pay("c", 0, "2026-12-01", 500)]),
    ]);
    expect(result.map((r) => r.provider)).toEqual([
      "afterpay",
      "klarna",
      "other",
    ]);
  });
});

describe("overdueCount", () => {
  it("counts unpaid payments due before today, missed ones included", () => {
    const items = [
      item(plan("a"), [
        pay("a", 0, "2026-11-01", 2500, "paid"),
        pay("a", 1, "2026-11-15", 2500),
        pay("a", 2, "2026-11-29", 2500, "missed"),
        pay("a", 3, "2026-12-13", 2500),
      ]),
      item(plan("b"), [pay("b", 0, TODAY, 1000)]),
    ];
    expect(overdueCount(items, TODAY)).toBe(2);
  });

  it("is 0 with nothing overdue", () => {
    expect(overdueCount([], TODAY)).toBe(0);
    expect(
      overdueCount([item(plan("a"), [pay("a", 0, TODAY, 1000)])], TODAY),
    ).toBe(0);
  });

  it("is 1 for the sample data on 2026-12-01 (Nike, due Nov 25)", () => {
    expect(overdueCount(demoItems("2026-12-01").items, "2026-12-01")).toBe(1);
  });
});
