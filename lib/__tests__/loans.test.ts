import { describe, expect, it } from "vitest";
import {
  extraEffect,
  extraOn,
  loanPayment,
  loanSchedule,
  monthInterest,
  monthlyDate,
  standing,
  withMonthlyExtra,
  type Extras,
  type LoanSchedule,
  type LoanTerms,
} from "@/lib/loans";

const mortgage: LoanTerms = { principalCents: 300_000_00, aprPercent: 6.5, termMonths: 360, startDate: "2023-05-15", paymentDay: 1 };
const car: LoanTerms = { principalCents: 25_000_00, aprPercent: 6, termMonths: 60, startDate: "2025-01-10" };
const zero: LoanTerms = { principalCents: 10_000_00, aprPercent: 0, termMonths: 12, startDate: "2026-01-31" };

const sum = (s: LoanSchedule, key: "paymentCents" | "principalCents" | "interestCents" | "extraCents") =>
  s.rows.reduce((t, r) => t + r[key], 0);

/** What has to be true of any schedule, whatever its terms and extras. */
function checkSchedule(terms: LoanTerms, extras: Extras = {}) {
  const s = loanSchedule(terms, extras);
  let balance = terms.principalCents;
  let previous = terms.startDate.slice(0, 7);
  for (const [i, r] of s.rows.entries()) {
    expect(r.number).toBe(i + 1);
    expect(r.interestCents).toBe(monthInterest(balance, terms.aprPercent));
    expect(r.paymentCents).toBe(r.principalCents + r.interestCents + r.escrowCents);
    expect(balance - r.principalCents).toBe(r.balanceCents);
    for (const v of [r.paymentCents, r.principalCents, r.interestCents, r.extraCents, r.balanceCents]) {
      expect(Number.isSafeInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
    }
    expect(r.date.slice(0, 7) > previous).toBe(true);
    previous = r.date.slice(0, 7);
    balance = r.balanceCents;
  }
  expect(balance).toBe(0);
  expect(sum(s, "principalCents")).toBe(terms.principalCents);
  expect(sum(s, "interestCents")).toBe(s.totalInterestCents);
  expect(s.rows.length).toBeLessThanOrEqual(terms.termMonths);
  expect(s.payoffDate).toBe(s.rows.at(-1)!.date);
  return s;
}

describe("loanPayment", () => {
  it("matches known payments", () => {
    expect(loanPayment(300_000_00, 6.5, 360)).toBe(1_896_20);
    expect(loanPayment(25_000_00, 6, 60)).toBe(483_32);
    expect(loanPayment(10_000_00, 0, 12)).toBe(833_33);
    // More, from standard tables.
    expect(loanPayment(100_000_00, 6, 360)).toBe(599_55);
    expect(loanPayment(200_000_00, 4, 180)).toBe(1_479_38);
    expect(loanPayment(1_000_00, 12, 12)).toBe(88_85);
  });

  it("is the whole loan plus a month's interest over one month", () => {
    expect(loanPayment(1_200_00, 12, 1)).toBe(1_212_00);
  });

  it("holds up at a tiny rate", () => {
    expect(loanPayment(12_000_00, 1e-9, 12)).toBe(1_000_00);
  });

  it("refuses terms that make no sense", () => {
    expect(() => loanPayment(0, 5, 12)).toThrow(/principalCents/);
    expect(() => loanPayment(100.5, 5, 12)).toThrow(/principalCents/);
    expect(() => loanPayment(100_00, -1, 12)).toThrow(/aprPercent/);
    expect(() => loanPayment(100_00, NaN, 12)).toThrow(/aprPercent/);
    expect(() => loanPayment(100_00, 5, 0)).toThrow(/termMonths/);
    expect(() => loanPayment(100_00, 5, 601)).toThrow(/termMonths/);
    expect(() => loanPayment(100_00, 5, 1.5)).toThrow(/termMonths/);
  });
});

describe("monthlyDate", () => {
  it("clamps to the last day of short months and doesn't drift", () => {
    expect([1, 2, 3, 13].map((n) => monthlyDate("2027-01-31", n, 31))).toEqual([
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
      "2028-02-29",
    ]);
  });

  it("uses the payment day, not the start day, across years", () => {
    expect(monthlyDate("2026-12-20", 1, 5)).toBe("2027-01-05");
    expect(monthlyDate("2026-12-20", 0, 31)).toBe("2026-12-31");
  });
});

describe("loanSchedule", () => {
  it("$300,000 at 6.5% for 30 years", () => {
    const s = checkSchedule(mortgage);
    expect(s.basePaymentCents).toBe(1_896_20);
    expect(s.rows).toHaveLength(360);
    // Month 1: $1,625.00 interest, $271.20 principal.
    expect(s.rows[0]).toEqual({
      number: 1,
      date: "2023-06-01",
      paymentCents: 1_896_20,
      principalCents: 271_20,
      interestCents: 1_625_00,
      extraCents: 0,
      escrowCents: 0,
      balanceCents: 299_728_80,
    });
    expect(s.payoffDate).toBe("2053-05-01");
    // $382,633 or so over the life of the loan.
    expect(Math.round(s.totalInterestCents / 100_00)).toBe(3826);
  });

  it("$25,000 at 6% for 60 months: every payment but the last is the same", () => {
    const s = checkSchedule(car);
    expect(s.rows).toHaveLength(60);
    expect(new Set(s.rows.slice(0, -1).map((r) => r.paymentCents))).toEqual(new Set([483_32]));
    // The last one absorbs the rounding.
    const last = s.rows.at(-1)!;
    expect(last.paymentCents).not.toBe(483_32);
    expect(Math.abs(last.paymentCents - 483_32)).toBeLessThan(60);
    expect(last.balanceCents).toBe(0);
    expect(sum(s, "paymentCents")).toBe(25_000_00 + s.totalInterestCents);
    expect(s.rows[0].date).toBe("2025-02-10");
  });

  it("$10,000 at 0% for 12 months: $833.33, and $833.37 last", () => {
    const s = checkSchedule(zero);
    expect(s.rows.map((r) => r.paymentCents)).toEqual([...Array(11).fill(833_33), 833_37]);
    expect(s.totalInterestCents).toBe(0);
    // Jan 31 clamps in short months and comes back to the 31st.
    expect(s.rows.slice(0, 3).map((r) => r.date)).toEqual(["2026-02-28", "2026-03-31", "2026-04-30"]);
  });

  it("ends at exactly $0.00 across many sizes, rates and terms", () => {
    for (const principalCents of [1, 100, 999_99, 12_345_67, 425_000_01]) {
      for (const aprPercent of [0, 0.01, 3.875, 7.99, 29.99]) {
        for (const termMonths of [1, 7, 36, 180, 480]) {
          checkSchedule({ principalCents, aprPercent, termMonths, startDate: "2024-02-29" });
        }
      }
    }
  });

  it("adds escrow and PMI to the payment without amortizing them", () => {
    const plain = loanSchedule(mortgage);
    const s = checkSchedule({ ...mortgage, escrowCents: 412_50, pmiCents: 95_00 });
    expect(s.monthlyPaymentCents).toBe(1_896_20 + 507_50);
    expect(s.basePaymentCents).toBe(1_896_20);
    expect(s.totalInterestCents).toBe(plain.totalInterestCents);
    expect(s.payoffDate).toBe(plain.payoffDate);
    expect(s.rows.map((r) => r.balanceCents)).toEqual(plain.rows.map((r) => r.balanceCents));
    expect(s.rows.every((r, i) => r.paymentCents === plain.rows[i].paymentCents + 507_50)).toBe(true);
  });

  it("refuses bad dates, payment days and extras", () => {
    expect(() => loanSchedule({ ...car, startDate: "2025-02-30" })).toThrow(/startDate/);
    expect(() => loanSchedule({ ...car, paymentDay: 32 })).toThrow(/paymentDay/);
    expect(() => loanSchedule({ ...car, escrowCents: -1 })).toThrow(/escrow/);
    expect(() => loanSchedule(car, { monthly: [{ from: "2025-02-01", cents: -5 }] })).toThrow(/monthly extra/);
    expect(() => loanSchedule(car, { lumpSums: [{ date: "nope", cents: 5 }] })).toThrow(/lump sum/);
  });
});

describe("extra payments", () => {
  const before = loanSchedule(mortgage);

  it("a monthly extra from the start shortens the loan and saves interest", () => {
    const after = checkSchedule(mortgage, { monthly: [{ from: mortgage.startDate, cents: 100_00 }] });
    const e = extraEffect(before, after);
    // Closed form: n = −ln(1 − P·r/(pmt+100)) / ln(1+r) = 311.4, so 312 payments.
    expect(after.rows).toHaveLength(312);
    expect(e.monthsSaved).toBe(48);
    expect(e.oldPayoffDate).toBe("2053-05-01");
    expect(e.newPayoffDate).toBe("2049-05-01");
    expect(e.interestSavedCents).toBe(before.totalInterestCents - after.totalInterestCents);
    expect(e.interestSavedCents!).toBeGreaterThan(60_000_00);
  });

  it("a monthly extra from partway leaves the earlier payments alone", () => {
    const after = checkSchedule(mortgage, { monthly: [{ from: "2026-12-22", cents: 100_00 }] });
    const firstExtra = after.rows.findIndex((r) => r.extraCents > 0);
    expect(after.rows[firstExtra].date).toBe("2027-01-01");
    expect(after.rows.slice(0, firstExtra)).toEqual(before.rows.slice(0, firstExtra));
    const e = extraEffect(before, after);
    expect(e.monthsSaved).toBeGreaterThan(0);
    expect(e.monthsSaved).toBeLessThan(48);
  });

  it("a lump sum counts from the first payment on or after its date", () => {
    for (const [date, month] of [["2027-01-01", "2027-01-01"], ["2027-01-02", "2027-02-01"]] as const) {
      const after = checkSchedule(mortgage, { lumpSums: [{ date, cents: 5_000_00 }] });
      const hit = after.rows.filter((r) => r.extraCents > 0);
      expect(hit).toHaveLength(1);
      expect(hit[0]).toMatchObject({ date: month, extraCents: 5_000_00 });
      expect(after.rows.length).toBeLessThan(360);
    }
  });

  it("both together save more than either alone", () => {
    const monthly = [{ from: "2027-01-01", cents: 100_00 }];
    const lumpSums = [{ date: "2027-01-01", cents: 5_000_00 }];
    const saved = (x: Extras) => extraEffect(before, checkSchedule(mortgage, x)).interestSavedCents!;
    expect(saved({ monthly, lumpSums })).toBeGreaterThan(Math.max(saved({ monthly }), saved({ lumpSums })));
  });

  it("never takes more than what's owed", () => {
    const after = checkSchedule(car, { lumpSums: [{ date: "2025-02-10", cents: 99_999_99 }] });
    expect(after.rows).toHaveLength(1);
    expect(after.rows[0].paymentCents).toBe(25_000_00 + 125_00);
    expect(after.payoffDate).toBe("2025-02-10");
  });

  it("no extra changes nothing", () => {
    const e = extraEffect(before, loanSchedule(mortgage, { monthly: [], lumpSums: [] }));
    expect(e).toMatchObject({ monthsSaved: 0, interestSavedCents: 0 });
  });

  it("extraOn takes the latest change on or before the date", () => {
    const steps = [{ from: "2026-06-01", cents: 200_00 }, { from: "2026-01-01", cents: 100_00 }, { from: "2026-09-01", cents: 0 }];
    expect(["2025-12-31", "2026-01-01", "2026-05-31", "2026-06-01", "2026-09-01"].map((d) => extraOn(steps, d))).toEqual([
      0, 100_00, 100_00, 200_00, 0,
    ]);
    expect(extraOn(undefined, "2026-01-01")).toBe(0);
  });

  it("withMonthlyExtra keeps the past and replaces today on", () => {
    const steps = [{ from: "2026-01-01", cents: 100_00 }];
    expect(withMonthlyExtra(steps, 200_00, "2026-06-01")).toEqual([...steps, { from: "2026-06-01", cents: 200_00 }]);
    expect(withMonthlyExtra(steps, 0, "2026-06-01")).toEqual([...steps, { from: "2026-06-01", cents: 0 }]);
    // The same amount again, or a change of mind the same day, adds nothing.
    expect(withMonthlyExtra(steps, 100_00, "2026-06-01")).toEqual(steps);
    expect(withMonthlyExtra([...steps, { from: "2026-06-01", cents: 50_00 }], 75_00, "2026-06-01")).toEqual([
      ...steps,
      { from: "2026-06-01", cents: 75_00 },
    ]);
    expect(withMonthlyExtra(undefined, 0, "2026-06-01")).toEqual([]);
  });
});

describe("standing: where a loan is today", () => {
  const s = loanSchedule(mortgage);

  it("before the first payment", () => {
    const at = standing(s, "2023-05-20");
    expect(at).toMatchObject({ balanceCents: 300_000_00, paidCount: 0, interestPaidCents: 0, interestLeftCents: s.totalInterestCents });
    expect(at.next?.date).toBe("2023-06-01");
  });

  it("mid-schedule: payments before today are made, one due today isn't yet", () => {
    const due = standing(s, "2026-12-01");
    const after = standing(s, "2026-12-02");
    expect(due.paidCount).toBe(42);
    expect(due.next?.date).toBe("2026-12-01");
    expect(after.paidCount).toBe(43);
    expect(after.next?.date).toBe("2027-01-01");
    expect(after.balanceCents).toBe(s.rows[42].balanceCents);
    expect(after.interestPaidCents).toBe(s.rows.slice(0, 43).reduce((t, r) => t + r.interestCents, 0));
    expect(after.interestPaidCents + after.interestLeftCents).toBe(s.totalInterestCents);
  });

  it("matches the closed-form balance to within rounding", () => {
    const r = 0.065 / 12;
    const k = 43;
    const pmt = (300_000 * r) / (1 - (1 + r) ** -360);
    const exact = 300_000 * (1 + r) ** k - (pmt * ((1 + r) ** k - 1)) / r;
    expect(Math.abs(standing(s, "2026-12-02").balanceCents / 100 - exact)).toBeLessThan(0.5);
  });

  it("once it's paid off", () => {
    expect(standing(s, "2060-01-01")).toEqual({
      balanceCents: 0,
      paidCount: 360,
      interestPaidCents: s.totalInterestCents,
      interestLeftCents: 0,
      next: null,
    });
  });

  it("takes a lump sum off before the next payment comes round, once", () => {
    const lumpSums = [{ date: "2026-12-10", cents: 5_000_00 }];
    const with5k = loanSchedule(mortgage, { lumpSums });
    const plain = standing(s, "2026-12-15").balanceCents;
    expect(standing(with5k, "2026-12-15", lumpSums).balanceCents).toBe(plain - 5_000_00);
    // After Jan 1 it's in the schedule and isn't taken off again.
    expect(standing(with5k, "2027-01-02", lumpSums).balanceCents).toBe(with5k.rows[43].balanceCents);
  });
});
