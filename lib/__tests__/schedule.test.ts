import { describe, expect, it } from "vitest";
import {
  dueBeforeNextPayday,
  generatePayments,
  generateSchedule,
  overdueCents,
  paycheckCommitment,
  paymentsInRange,
  payDatesInRange,
  stackedWeeks,
  totalOutstanding,
  upcomingPayDates,
} from "@/lib/schedule";
import type { Payment, PaySchedule, Plan } from "@/lib/types";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: "p1",
    provider: "afterpay",
    merchant: "Nike",
    purchaseCents: 10000,
    planType: "pay_in_4",
    startDate: "2026-02-26",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    createdAt: "2026-02-26T12:00:00.000Z",
    ...overrides,
  };
}

function monthlyPlan(overrides: Partial<Plan> = {}): Plan {
  return plan({
    provider: "affirm",
    planType: "monthly",
    installmentCount: 12,
    firstPaymentAtPurchase: false,
    aprPercent: 0,
    ...overrides,
  });
}

let seq = 0;
function pay(
  dueDate: string,
  amountCents: number,
  status: Payment["status"] = "upcoming",
): Payment {
  return { id: `x${seq++}`, planId: "p", dueDate, amountCents, status };
}

const dates = (ps: Payment[]) => ps.map((p) => p.dueDate);
const amounts = (ps: Payment[]) => ps.map((p) => p.amountCents);
const sum = (ps: Payment[]) => ps.reduce((s, p) => s + p.amountCents, 0);

// ---------------------------------------------------------------------------
// generatePayments: pay_in_4
// ---------------------------------------------------------------------------

describe("generatePayments — pay_in_4", () => {
  it("splits evenly into 4 payments every 14 days, first at purchase", () => {
    const ps = generatePayments(plan());
    expect(amounts(ps)).toEqual([2500, 2500, 2500, 2500]);
    // Crosses the 2026-03-08 DST change without drifting.
    expect(dates(ps)).toEqual([
      "2026-02-26",
      "2026-03-12",
      "2026-03-26",
      "2026-04-09",
    ]);
  });

  it("puts odd remainder cents on the first payment", () => {
    expect(amounts(generatePayments(plan({ purchaseCents: 10003 })))).toEqual([
      2503, 2500, 2500, 2500,
    ]);
    expect(amounts(generatePayments(plan({ purchaseCents: 10001 })))).toEqual([
      2501, 2500, 2500, 2500,
    ]);
  });

  it("starts 14 days after purchase when first payment isn't at purchase", () => {
    const ps = generatePayments(plan({ firstPaymentAtPurchase: false }));
    expect(dates(ps)).toEqual([
      "2026-03-12",
      "2026-03-26",
      "2026-04-09",
      "2026-04-23",
    ]);
  });

  it("crosses the year boundary", () => {
    const ps = generatePayments(plan({ startDate: "2026-12-20" }));
    expect(dates(ps)).toEqual([
      "2026-12-20",
      "2027-01-03",
      "2027-01-17",
      "2027-01-31",
    ]);
  });

  it("produces deterministic ids and upcoming status", () => {
    const ps = generatePayments(plan({ id: "abc" }));
    expect(ps.map((p) => p.id)).toEqual(["abc-0", "abc-1", "abc-2", "abc-3"]);
    expect(ps.every((p) => p.planId === "abc" && p.status === "upcoming")).toBe(
      true,
    );
    expect(generatePayments(plan({ id: "abc" }))).toEqual(ps);
  });

  it("reports zero interest", () => {
    expect(generateSchedule(plan()).totalInterestCents).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// generatePayments: pay_in_30
// ---------------------------------------------------------------------------

describe("generatePayments — pay_in_30", () => {
  const p30 = (startDate: string) =>
    plan({
      provider: "klarna",
      planType: "pay_in_30",
      installmentCount: 1,
      firstPaymentAtPurchase: false,
      purchaseCents: 4999,
      startDate,
    });

  it("is one full payment 30 days after purchase", () => {
    const ps = generatePayments(p30("2026-01-15"));
    expect(ps).toHaveLength(1);
    expect(ps[0]).toMatchObject({ dueDate: "2026-02-14", amountCents: 4999 });
  });

  it("counts Feb 29 in leap years", () => {
    expect(generatePayments(p30("2026-02-10"))[0].dueDate).toBe("2026-03-12");
    expect(generatePayments(p30("2028-02-10"))[0].dueDate).toBe("2028-03-11");
  });
});

// ---------------------------------------------------------------------------
// generatePayments: monthly
// ---------------------------------------------------------------------------

describe("generatePayments — monthly", () => {
  it("first payment is one month after start", () => {
    const ps = generatePayments(
      monthlyPlan({ startDate: "2026-03-10", installmentCount: 3 }),
    );
    expect(dates(ps)).toEqual(["2026-04-10", "2026-05-10", "2026-06-10"]);
  });

  it("clamps a Jan 31 start to month end without drifting", () => {
    const ps = generatePayments(
      monthlyPlan({ startDate: "2025-01-31", installmentCount: 4 }),
    );
    expect(dates(ps)).toEqual([
      "2025-02-28",
      "2025-03-31",
      "2025-04-30",
      "2025-05-31",
    ]);
  });

  it("uses Feb 29 in a leap year", () => {
    const ps = generatePayments(
      monthlyPlan({ startDate: "2028-01-31", installmentCount: 3 }),
    );
    expect(dates(ps)).toEqual(["2028-02-29", "2028-03-31", "2028-04-30"]);
  });

  it("0% APR: equal payments, final one absorbs rounding", () => {
    expect(
      amounts(
        generatePayments(
          monthlyPlan({ purchaseCents: 10000, installmentCount: 3 }),
        ),
      ),
    ).toEqual([3333, 3333, 3334]);
    expect(
      amounts(
        generatePayments(
          monthlyPlan({ purchaseCents: 10001, installmentCount: 3 }),
        ),
      ),
    ).toEqual([3333, 3333, 3335]);
  });

  it("never produces a negative payment on tiny amounts", () => {
    // Rounding 0.5¢ up each month would overshoot: 1+1+1+1+1 then -2.
    expect(
      amounts(
        generatePayments(
          monthlyPlan({ purchaseCents: 3, installmentCount: 6 }),
        ),
      ),
    ).toEqual([0, 0, 0, 0, 0, 3]);
    const s = generateSchedule(
      monthlyPlan({
        purchaseCents: 99,
        installmentCount: 24,
        aprPercent: 29.99,
      }),
    );
    expect(s.payments.every((p) => p.amountCents >= 0)).toBe(true);
    expect(sum(s.payments)).toBe(99 + s.totalInterestCents);
  });

  it("treats missing aprPercent as 0%", () => {
    const s = generateSchedule(
      monthlyPlan({ aprPercent: undefined, installmentCount: 3 }),
    );
    expect(s.totalInterestCents).toBe(0);
    expect(sum(s.payments)).toBe(10000);
  });

  it("amortizes $1,000 over 12 months at 10% APR", () => {
    const s = generateSchedule(
      monthlyPlan({ purchaseCents: 100000, aprPercent: 10 }),
    );
    const ps = s.payments;
    expect(ps).toHaveLength(12);
    // Standard calculators: $87.92/month, ~$54.99 total interest.
    expect(amounts(ps.slice(0, 11)).every((a) => a === 8792)).toBe(true);
    expect(Math.abs(ps[11].amountCents - 8792)).toBeLessThanOrEqual(12);
    expect(s.totalInterestCents).toBeGreaterThanOrEqual(5495);
    expect(s.totalInterestCents).toBeLessThanOrEqual(5503);
    expect(sum(ps)).toBe(100000 + s.totalInterestCents);
  });

  it("handles 36% APR on an odd amount exactly", () => {
    const s = generateSchedule(
      monthlyPlan({
        purchaseCents: 123457,
        aprPercent: 36,
        installmentCount: 6,
      }),
    );
    expect(s.totalInterestCents).toBeGreaterThan(0);
    expect(sum(s.payments)).toBe(123457 + s.totalInterestCents);
    expect(s.payments.every((p) => Number.isInteger(p.amountCents))).toBe(true);
  });

  it("supports 48 installments", () => {
    const ps = generatePayments(
      monthlyPlan({
        purchaseCents: 100000,
        installmentCount: 48,
        startDate: "2026-01-31",
      }),
    );
    expect(ps).toHaveLength(48);
    expect(sum(ps)).toBe(100000);
    expect(ps[0].dueDate).toBe("2026-02-28");
    expect(ps[47].dueDate).toBe("2030-01-31");
  });
});

// ---------------------------------------------------------------------------
// generatePayments: validation + invariants
// ---------------------------------------------------------------------------

describe("generatePayments — input guards", () => {
  it.each([
    ["float cents", { purchaseCents: 100.5 }],
    ["zero cents", { purchaseCents: 0 }],
    ["negative cents", { purchaseCents: -100 }],
    ["bad date", { startDate: "2026-02-30" }],
    ["timestamp date", { startDate: "2026-02-01T00:00:00Z" }],
    ["pay_in_4 with 3 installments", { installmentCount: 3 }],
    ["pay_in_30 with 4 installments", { planType: "pay_in_30" as const }],
    [
      "monthly with 0 installments",
      { planType: "monthly" as const, installmentCount: 0 },
    ],
    [
      "negative APR",
      { planType: "monthly" as const, installmentCount: 6, aprPercent: -1 },
    ],
  ])("throws on %s", (_, overrides) => {
    expect(() => generatePayments(plan(overrides))).toThrow();
  });
});

describe("generatePayments — invariants", () => {
  it("every amount is an integer and totals are exact", () => {
    const cents = [1, 3, 99, 1001, 9999, 12345, 250000];
    for (const purchaseCents of cents) {
      for (const p of [
        plan({ purchaseCents }),
        plan({
          purchaseCents,
          planType: "pay_in_30",
          installmentCount: 1,
        }),
        ...[3, 6, 12, 24].flatMap((n) =>
          [0, 7.99, 29.99].map((aprPercent) =>
            monthlyPlan({ purchaseCents, installmentCount: n, aprPercent }),
          ),
        ),
      ]) {
        const s = generateSchedule(p);
        expect(s.payments.every((x) => Number.isInteger(x.amountCents))).toBe(
          true,
        );
        expect(s.payments.every((x) => x.amountCents >= 0)).toBe(true);
        expect(sum(s.payments)).toBe(purchaseCents + s.totalInterestCents);
        expect(s.totalInterestCents).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// totalOutstanding / overdueCents / paymentsInRange
// ---------------------------------------------------------------------------

describe("totalOutstanding", () => {
  it("sums upcoming and missed, excludes paid", () => {
    const ps = [
      pay("2026-01-01", 1000, "paid"),
      pay("2026-01-15", 2000, "missed"),
      pay("2026-02-01", 3000),
      pay("2025-12-01", 500), // overdue, never marked: still owed
    ];
    expect(totalOutstanding(ps)).toBe(5500);
  });

  it("is 0 for a fully paid plan", () => {
    const ps = generatePayments(plan()).map((p) => ({
      ...p,
      status: "paid" as const,
    }));
    expect(totalOutstanding(ps)).toBe(0);
  });

  it("is 0 for no payments", () => {
    expect(totalOutstanding([])).toBe(0);
  });
});

describe("overdueCents", () => {
  it("counts unpaid payments due before today, not today itself", () => {
    const ps = [
      pay("2026-03-01", 1000),
      pay("2026-03-02", 2000, "missed"),
      pay("2026-03-03", 4000), // today
      pay("2026-02-01", 8000, "paid"),
    ];
    expect(overdueCents(ps, "2026-03-03")).toBe(3000);
    expect(overdueCents([], "2026-03-03")).toBe(0);
  });
});

describe("paymentsInRange", () => {
  it("is inclusive on both ends and sorted", () => {
    const ps = [
      pay("2026-03-31", 1),
      pay("2026-02-28", 2),
      pay("2026-03-01", 3),
      pay("2026-03-15", 4),
      pay("2026-04-01", 5),
    ];
    expect(amounts(paymentsInRange(ps, "2026-03-01", "2026-03-31"))).toEqual([
      3, 4, 1,
    ]);
  });

  it("includes all statuses and handles empty input", () => {
    const ps = [pay("2026-03-05", 1, "paid"), pay("2026-03-06", 2, "missed")];
    expect(paymentsInRange(ps, "2026-03-01", "2026-03-31")).toHaveLength(2);
    expect(paymentsInRange([], "2026-03-01", "2026-03-31")).toEqual([]);
  });

  it("does not mutate the input", () => {
    const ps = [pay("2026-03-10", 1), pay("2026-03-05", 2)];
    paymentsInRange(ps, "2026-03-01", "2026-03-31");
    expect(amounts(ps)).toEqual([1, 2]);
  });
});

// ---------------------------------------------------------------------------
// stackedWeeks
// ---------------------------------------------------------------------------

describe("stackedWeeks", () => {
  it("groups 2+ payments in a Sunday–Saturday week", () => {
    const ps = [pay("2026-03-07", 100), pay("2026-03-02", 200)];
    expect(stackedWeeks(ps)).toEqual([
      { weekStart: "2026-03-01", payments: [ps[1], ps[0]], totalCents: 300 },
    ]);
  });

  it("splits Saturday and the following Sunday into different weeks", () => {
    expect(
      stackedWeeks([pay("2026-03-07", 100), pay("2026-03-08", 200)]),
    ).toEqual([]);
  });

  it("respects a custom threshold", () => {
    const ps = [
      pay("2026-03-02", 1),
      pay("2026-03-03", 2),
      pay("2026-03-09", 3),
      pay("2026-03-10", 4),
      pay("2026-03-11", 5),
    ];
    const weeks = stackedWeeks(ps, 3);
    expect(weeks.map((w) => w.weekStart)).toEqual(["2026-03-08"]);
    expect(weeks[0].totalCents).toBe(12);
  });

  it("ignores paid payments but counts missed ones", () => {
    const ps = [
      pay("2026-03-02", 100, "paid"),
      pay("2026-03-03", 200),
      pay("2026-03-09", 300, "missed"),
      pay("2026-03-10", 400),
    ];
    const weeks = stackedWeeks(ps);
    expect(weeks.map((w) => w.weekStart)).toEqual(["2026-03-08"]);
    expect(weeks[0].totalCents).toBe(700);
  });

  it("returns weeks sorted, including across a year boundary", () => {
    const ps = [
      pay("2027-01-05", 1),
      pay("2027-01-06", 1),
      pay("2026-12-31", 1),
      pay("2027-01-01", 1), // same week as Dec 31 (starts Sun Dec 27)
    ];
    expect(stackedWeeks(ps).map((w) => w.weekStart)).toEqual([
      "2026-12-27",
      "2027-01-03",
    ]);
  });

  it("finds stacking across real plans from different providers", () => {
    const a = generatePayments(plan({ id: "a", startDate: "2026-03-02" }));
    const b = generatePayments(
      plan({ id: "b", provider: "klarna", startDate: "2026-03-04" }),
    );
    const weeks = stackedWeeks([...a, ...b]);
    expect(weeks).toHaveLength(4);
    expect(weeks.every((w) => w.payments.length === 2)).toBe(true);
    expect(stackedWeeks([])).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// upcomingPayDates
// ---------------------------------------------------------------------------

describe("upcomingPayDates", () => {
  const sched = (
    frequency: PaySchedule["frequency"],
    nextPayDate: string,
  ): PaySchedule => ({ frequency, nextPayDate, netPayCents: 100000 });

  it("weekly and biweekly", () => {
    expect(
      upcomingPayDates(sched("weekly", "2026-03-06"), "2026-03-01", 3),
    ).toEqual(["2026-03-06", "2026-03-13", "2026-03-20"]);
    expect(
      upcomingPayDates(sched("biweekly", "2026-03-06"), "2026-03-01", 3),
    ).toEqual(["2026-03-06", "2026-03-20", "2026-04-03"]);
  });

  it("monthly from the 31st clamps per month without drifting", () => {
    expect(
      upcomingPayDates(sched("monthly", "2026-01-31"), "2026-01-01", 4),
    ).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });

  it("rolls a stale nextPayDate forward to today or later", () => {
    expect(
      upcomingPayDates(sched("weekly", "2026-01-02"), "2026-03-01", 2),
    ).toEqual(["2026-03-06", "2026-03-13"]);
    expect(
      upcomingPayDates(sched("biweekly", "2026-01-02"), "2026-03-01", 1),
    ).toEqual(["2026-03-13"]);
  });

  it("includes a payday that falls on today", () => {
    expect(
      upcomingPayDates(sched("weekly", "2026-03-06"), "2026-03-06", 1),
    ).toEqual(["2026-03-06"]);
  });

  it("throws on an invalid nextPayDate", () => {
    expect(() =>
      upcomingPayDates(sched("weekly", "03/06/2026"), "2026-03-01", 1),
    ).toThrow();
  });

  describe("semimonthly (15th + last day, weekends → previous Friday)", () => {
    const semi = (next: string, today: string, n: number) =>
      upcomingPayDates(sched("semimonthly", next), today, n);

    it("runs across February in a common year", () => {
      // Feb 15 2026 is Sun → Fri 13; Feb 28 is Sat → Fri 27; Mar 15 is Sun → Fri 13.
      expect(semi("2026-01-30", "2026-01-01", 5)).toEqual([
        "2026-01-30",
        "2026-02-13",
        "2026-02-27",
        "2026-03-13",
        "2026-03-31",
      ]);
    });

    it("moves a 15th on Sunday to Friday the 13th", () => {
      expect(semi("2026-02-27", "2026-02-01", 3)).toEqual([
        "2026-02-27",
        "2026-03-13",
        "2026-03-31",
      ]);
    });

    it("moves a 15th on Saturday to Friday the 14th", () => {
      expect(semi("2026-07-31", "2026-07-01", 3)).toEqual([
        "2026-07-31",
        "2026-08-14",
        "2026-08-31",
      ]);
    });

    it("moves a month end on Sunday to the Friday before", () => {
      // May 31 2026 is Sunday.
      expect(semi("2026-05-15", "2026-05-01", 3)).toEqual([
        "2026-05-15",
        "2026-05-29",
        "2026-06-15",
      ]);
    });

    it("moves a month end on Saturday to the Friday before", () => {
      // Oct 31 2026 is Saturday; Nov 15 is Sunday.
      expect(semi("2026-10-15", "2026-10-01", 3)).toEqual([
        "2026-10-15",
        "2026-10-30",
        "2026-11-13",
      ]);
    });

    it("continues from the nominal date when nextPayDate is a shifted Friday", () => {
      // User enters Fri Mar 13 (the shifted 15th): next must be Mar 31, not Mar 15.
      expect(semi("2026-03-13", "2026-03-01", 3)).toEqual([
        "2026-03-13",
        "2026-03-31",
        "2026-04-15",
      ]);
    });

    it("joins the 15th / month-end pattern from an off-pattern date", () => {
      expect(semi("2026-04-10", "2026-04-01", 3)).toEqual([
        "2026-04-10",
        "2026-04-15",
        "2026-04-30",
      ]);
      expect(semi("2026-04-20", "2026-04-01", 2)).toEqual([
        "2026-04-20",
        "2026-04-30",
      ]);
    });

    it("compares the shifted date against today when rolling forward", () => {
      // Feb 28 2026 (Sat) shifts to Fri 27, which is before today (28).
      expect(semi("2026-02-13", "2026-02-28", 1)).toEqual(["2026-03-13"]);
    });
  });
});

// ---------------------------------------------------------------------------
// paycheckCommitment
// ---------------------------------------------------------------------------

function check(
  payDate: string,
  nextPayDate: string,
  committedCents: number,
  percentOfPay: number,
  remainingCents: number,
  overdueCents = 0,
) {
  return {
    payDate,
    nextPayDate,
    committedCents,
    overdueCents,
    percentOfPay,
    remainingCents,
  };
}

describe("paycheckCommitment", () => {
  const weekly: PaySchedule = {
    frequency: "weekly",
    nextPayDate: "2026-03-06",
    netPayCents: 100000,
  };

  it("sums unpaid payments from each payday up to (not including) the next", () => {
    const ps = [
      pay("2026-03-05", 9999), // before first payday
      pay("2026-03-06", 10000), // on payday
      pay("2026-03-12", 20000),
      pay("2026-03-13", 30000), // next payday → next window
      pay("2026-03-07", 50000, "paid"),
      pay("2026-03-08", 5000, "missed"),
    ];
    const result = paycheckCommitment(ps, weekly, "2026-03-01", 3);
    expect(result).toEqual([
      check("2026-03-06", "2026-03-13", 35000, 35, 65000),
      check("2026-03-13", "2026-03-20", 30000, 30, 70000),
      check("2026-03-20", "2026-03-27", 0, 0, 100000),
    ]);
  });

  it("defaults to 6 paychecks", () => {
    expect(paycheckCommitment([], weekly, "2026-03-01")).toHaveLength(6);
  });

  it("can exceed 100% of pay", () => {
    const [first] = paycheckCommitment(
      [pay("2026-03-06", 150000)],
      weekly,
      "2026-03-01",
      1,
    );
    expect(first.percentOfPay).toBe(150);
  });

  it("returns 0% when net pay is 0", () => {
    const [first] = paycheckCommitment(
      [pay("2026-03-06", 1000)],
      { ...weekly, netPayCents: 0 },
      "2026-03-01",
      1,
    );
    expect(first).toEqual(check("2026-03-06", "2026-03-13", 1000, 0, -1000));
  });

  it("is 0 everywhere for a fully paid plan", () => {
    const ps = generatePayments(plan({ startDate: "2026-03-06" })).map((p) => ({
      ...p,
      status: "paid" as const,
    }));
    const result = paycheckCommitment(ps, weekly, "2026-03-01", 6);
    expect(result.every((r) => r.committedCents === 0)).toBe(true);
  });

  it("uses shifted semimonthly windows", () => {
    // Paydays Fri Mar 13 (shifted 15th) and Tue Mar 31. A Sat Mar 14 payment
    // lands after the Mar 13 payday, so it belongs to that check.
    const ps = [pay("2026-03-14", 4000), pay("2026-03-30", 6000)];
    const result = paycheckCommitment(
      ps,
      {
        frequency: "semimonthly",
        nextPayDate: "2026-02-27",
        netPayCents: 200000,
      },
      "2026-03-01",
      2,
    );
    expect(result).toEqual([
      check("2026-03-13", "2026-03-31", 10000, 5, 190000),
      check("2026-03-31", "2026-04-15", 0, 0, 200000),
    ]);
  });

  it("integrates with generated plans across providers", () => {
    const ps = [
      ...generatePayments(plan({ id: "a", startDate: "2026-03-06" })), // 2500 on 3/6, 3/20, 4/3, 4/17
      ...generatePayments(
        monthlyPlan({ id: "b", startDate: "2026-02-10", installmentCount: 3 }),
      ), // 3333 on 3/10, 3333 on 4/10, 3334 on 5/10
    ];
    const result = paycheckCommitment(
      ps,
      { frequency: "biweekly", nextPayDate: "2026-03-06", netPayCents: 50000 },
      "2026-03-01",
      3,
    );
    expect(result.map((r) => [r.payDate, r.committedCents])).toEqual([
      ["2026-03-06", 2500 + 3333],
      ["2026-03-20", 2500],
      ["2026-04-03", 2500 + 3333],
    ]);
  });
});

describe("paycheckCommitment: overdue payments", () => {
  // Paydays every Friday from Mar 6. Today is Wed Mar 4.
  const weekly: PaySchedule = {
    frequency: "weekly",
    nextPayDate: "2026-03-06",
    netPayCents: 100000,
  };
  const TODAY = "2026-03-04";

  it("carries a missed payment onto the next paycheck", () => {
    const result = paycheckCommitment(
      [pay("2026-02-25", 2500, "missed"), pay("2026-03-06", 1000)],
      weekly,
      TODAY,
      2,
    );
    expect(result).toEqual([
      check("2026-03-06", "2026-03-13", 3500, 3.5, 96500, 2500),
      check("2026-03-13", "2026-03-20", 0, 0, 100000),
    ]);
  });

  it("carries an unpaid upcoming payment that is overdue", () => {
    const [first] = paycheckCommitment(
      [pay("2026-03-03", 4000)],
      weekly,
      TODAY,
      1,
    );
    expect(first.overdueCents).toBe(4000);
    expect(first.committedCents).toBe(4000);
  });

  it("ignores paid payments whose due date has passed", () => {
    const [first] = paycheckCommitment(
      [pay("2026-03-03", 4000, "paid")],
      weekly,
      TODAY,
      1,
    );
    expect(first).toEqual(check("2026-03-06", "2026-03-13", 0, 0, 100000));
  });

  it("puts a payment due exactly on a payday on that payday's check", () => {
    const result = paycheckCommitment(
      [pay("2026-03-06", 1000), pay("2026-03-13", 2000)],
      weekly,
      TODAY,
      2,
    );
    expect(result.map((r) => r.committedCents)).toEqual([1000, 2000]);
  });

  it("on payday, counts overdue and due-today payments on today's check", () => {
    const result = paycheckCommitment(
      [pay("2026-03-05", 3000, "missed"), pay("2026-03-06", 1000)],
      weekly,
      "2026-03-06",
      2,
    );
    expect(result[0]).toEqual(
      check("2026-03-06", "2026-03-13", 4000, 4, 96000, 3000),
    );
    expect(result[1].committedCents).toBe(0);
  });

  it("leaves payments due before the next payday (not yet overdue) off every check", () => {
    const result = paycheckCommitment(
      [pay("2026-03-04", 1500), pay("2026-03-05", 2500)],
      weekly,
      TODAY,
      6,
    );
    expect(result.every((r) => r.committedCents === 0)).toBe(true);
  });

  it("goes negative on remaining when over-committed", () => {
    const [first] = paycheckCommitment(
      [pay("2026-03-01", 60000, "missed"), pay("2026-03-07", 70000)],
      weekly,
      TODAY,
      1,
    );
    expect(first.percentOfPay).toBe(130);
    expect(first.remainingCents).toBe(-30000);
  });
});

describe("dueBeforeNextPayday", () => {
  const weekly: PaySchedule = {
    frequency: "weekly",
    nextPayDate: "2026-03-06",
    netPayCents: 100000,
  };

  it("returns unpaid payments due from today until the next payday", () => {
    const due = dueBeforeNextPayday(
      [
        pay("2026-03-05", 2500),
        pay("2026-03-04", 1500),
        pay("2026-03-03", 9999), // overdue: belongs to the next check instead
        pay("2026-03-05", 7777, "paid"),
        pay("2026-03-06", 1000), // on payday: belongs to that check
      ],
      weekly,
      "2026-03-04",
    );
    expect(due.payments.map((p) => [p.dueDate, p.amountCents])).toEqual([
      ["2026-03-04", 1500],
      ["2026-03-05", 2500],
    ]);
    expect(due.totalCents).toBe(4000);
  });

  it("is empty on payday", () => {
    const due = dueBeforeNextPayday(
      [pay("2026-03-06", 1000)],
      weekly,
      "2026-03-06",
    );
    expect(due).toEqual({ payments: [], totalCents: 0 });
  });

  it("counts a missed payment that isn't due yet", () => {
    const due = dueBeforeNextPayday(
      [pay("2026-03-05", 1000, "missed")],
      weekly,
      "2026-03-04",
    );
    expect(due.totalCents).toBe(1000);
  });
});

// ---------------------------------------------------------------------------
// payDatesInRange
// ---------------------------------------------------------------------------

describe("payDatesInRange", () => {
  const sched = (
    frequency: PaySchedule["frequency"],
    nextPayDate: string,
  ): PaySchedule => ({ frequency, nextPayDate, netPayCents: 100000 });

  it("finds the sample data's two December checks", () => {
    expect(
      payDatesInRange(sched("biweekly", "2026-12-04"), "2026-12-01", "2026-12-31"),
    ).toEqual(["2026-12-04", "2026-12-18"]);
  });

  it("reaches back before nextPayDate (biweekly and weekly)", () => {
    expect(
      payDatesInRange(sched("biweekly", "2026-12-04"), "2026-11-01", "2026-11-30"),
    ).toEqual(["2026-11-06", "2026-11-20"]);
    expect(
      payDatesInRange(sched("weekly", "2026-03-06"), "2026-02-01", "2026-03-31"),
    ).toEqual([
      "2026-02-06",
      "2026-02-13",
      "2026-02-20",
      "2026-02-27",
      "2026-03-06",
      "2026-03-13",
      "2026-03-20",
      "2026-03-27",
    ]);
  });

  it("includes both ends of the range", () => {
    expect(
      payDatesInRange(sched("weekly", "2026-03-06"), "2026-02-27", "2026-03-13"),
    ).toEqual(["2026-02-27", "2026-03-06", "2026-03-13"]);
  });

  it("monthly from the 31st clamps both ways without drifting", () => {
    expect(
      payDatesInRange(sched("monthly", "2026-01-31"), "2025-11-01", "2026-04-30"),
    ).toEqual([
      "2025-11-30",
      "2025-12-31",
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ]);
  });

  it("monthly from a leap day", () => {
    expect(
      payDatesInRange(sched("monthly", "2028-02-29"), "2028-01-01", "2028-04-30"),
    ).toEqual(["2028-01-29", "2028-02-29", "2028-03-29", "2028-04-29"]);
  });

  it("semimonthly: the 15th and month end, weekends moved to Friday", () => {
    // Mar 15 2026 is a Sunday (paid Fri Mar 13); Feb 15 a Sunday, Feb 28 a Saturday.
    expect(
      payDatesInRange(sched("semimonthly", "2026-03-13"), "2026-02-01", "2026-03-31"),
    ).toEqual(["2026-02-13", "2026-02-27", "2026-03-13", "2026-03-31"]);
  });

  it("semimonthly from an off-pattern date keeps the anchor itself", () => {
    expect(
      payDatesInRange(sched("semimonthly", "2026-03-20"), "2026-03-01", "2026-04-30"),
    ).toEqual(["2026-03-13", "2026-03-20", "2026-03-31", "2026-04-15", "2026-04-30"]);
  });

  it("matches upcomingPayDates from the anchor on", () => {
    for (const frequency of ["weekly", "biweekly", "semimonthly", "monthly"] as const) {
      const s = sched(frequency, "2026-01-30");
      const upcoming = upcomingPayDates(s, "2026-01-30", 8);
      expect(payDatesInRange(s, "2026-01-30", upcoming[7])).toEqual(upcoming);
    }
  });

  it("is empty for a range with no payday, or a backwards range", () => {
    expect(
      payDatesInRange(sched("monthly", "2026-01-15"), "2026-02-16", "2026-03-14"),
    ).toEqual([]);
    expect(
      payDatesInRange(sched("weekly", "2026-03-06"), "2026-03-31", "2026-03-01"),
    ).toEqual([]);
  });

  it("rejects a malformed nextPayDate", () => {
    expect(() =>
      payDatesInRange(sched("weekly", "2026-3-6"), "2026-03-01", "2026-03-31"),
    ).toThrow();
  });
});
