import { describe, expect, it } from "vitest";
import { cardNote, cardSchedule, minimumPayment, NEVER_PAID_OFF, OVER_100_YEARS, type CardTerms } from "@/lib/cards";
import { extraEffect, monthInterest, standing, type Extras } from "@/lib/loans";

const card: CardTerms = {
  balanceCents: 5_000_00,
  aprPercent: 24,
  payment: { kind: "fixed", cents: 200_00 },
  startDate: "2026-12-10",
  paymentDay: 20,
};

function check(terms: CardTerms, extras: Extras = {}) {
  const s = cardSchedule(terms, extras);
  let balance = terms.balanceCents;
  for (const r of s.rows) {
    expect(r.interestCents).toBe(monthInterest(balance, terms.aprPercent));
    expect(balance + r.interestCents - r.paymentCents).toBe(r.balanceCents);
    expect(Number.isSafeInteger(r.balanceCents)).toBe(true);
    balance = r.balanceCents;
  }
  if (s.outcome === "paid-off") {
    expect(balance).toBe(0);
    expect(s.months).toBe(s.rows.length);
    expect(s.rows.reduce((t, r) => t + r.paymentCents, 0)).toBe(terms.balanceCents + s.totalInterestCents);
  } else {
    expect(s).toMatchObject({ payoffDate: null, months: null });
  }
  return s;
}

describe("minimumPayment", () => {
  it("is the greater of $25 or 1% of the balance plus the month's interest", () => {
    // $5,000 at 24%: $50.00 + $100.00.
    expect(minimumPayment(5_000_00, 24)).toBe(150_00);
    // $1,000 at 0%: 1% is $10.00, so $25.00.
    expect(minimumPayment(1_000_00, 0)).toBe(25_00);
    // $1,000 at 24%: $10 + $20 = $30.
    expect(minimumPayment(1_000_00, 24)).toBe(30_00);
  });

  it("is never more than what's owed", () => {
    expect(minimumPayment(10_00, 24)).toBe(10_20);
  });
});

describe("cardSchedule", () => {
  it("a fixed payment: months to payoff match the closed form", () => {
    const s = check(card);
    // n = −ln(1 − B·r/p) / ln(1+r) = −ln(0.5)/ln(1.02) = 35.003, so 36 (the last is cents).
    expect(s.months).toBe(36);
    expect(s.outcome).toBe("paid-off");
    expect(s.totalInterestCents).toBeGreaterThan(1_990_00);
    expect(s.totalInterestCents).toBeLessThan(2_010_00);
    expect(cardNote(s)).toBeNull();
  });

  it("starts on this month's payment day if it's still ahead, else next month's", () => {
    expect(check(card).rows[0].date).toBe("2026-12-20");
    expect(check({ ...card, startDate: "2026-12-20" }).rows[0].date).toBe("2027-01-20");
    expect(check({ ...card, startDate: "2027-01-31", paymentDay: 31 }).rows.slice(0, 2).map((r) => r.date)).toEqual([
      "2027-02-28",
      "2027-03-31",
    ]);
  });

  it("the minimum gets smaller as the balance does, and still ends", () => {
    const s = check({ ...card, payment: { kind: "minimum" } });
    expect(s.monthlyPaymentCents).toBe(150_00);
    expect(s.outcome).toBe("paid-off");
    expect(s.rows[1].paymentCents).toBeLessThan(s.rows[0].paymentCents);
    expect(s.months!).toBeGreaterThan(check(card).months!);
    expect(s.totalInterestCents).toBeGreaterThan(check(card).totalInterestCents);
  });

  it("pays 0% off by dividing", () => {
    const s = check({ ...card, aprPercent: 0, payment: { kind: "fixed", cents: 300_00 } });
    expect(s.months).toBe(17);
    expect(s.rows.at(-1)!.paymentCents).toBe(200_00);
    expect(s.totalInterestCents).toBe(0);
  });

  it("says a payment that doesn't cover the interest never pays it off, and stops", () => {
    // $5,000 at 24% is $100.00 of interest a month.
    for (const cents of [0, 50_00, 100_00]) {
      const s = check({ ...card, payment: { kind: "fixed", cents } });
      expect(s.outcome).toBe("never");
      expect(cardNote(s)).toBe(NEVER_PAID_OFF);
      expect(NEVER_PAID_OFF).toBe("This payment never pays it off");
      expect(s.rows.length).toBeLessThanOrEqual(120);
      expect(s.rows[0].paymentCents).toBe(cents);
    }
  });

  it("one cent more than the interest does pay it off, eventually", () => {
    const s = check({ ...card, payment: { kind: "fixed", cents: 100_01 } });
    expect(s.outcome).toBe("paid-off");
    expect(s.months!).toBeGreaterThan(400);
  });

  it("$0 a month at 0% never ends either; $1 a month on $10,000 is over 100 years", () => {
    const none = check({ ...card, aprPercent: 0, payment: { kind: "fixed", cents: 0 } });
    expect(none.outcome).toBe("never");
    const slow = check({ ...card, balanceCents: 10_000_00, aprPercent: 0, payment: { kind: "fixed", cents: 1_00 } });
    expect(slow.outcome).toBe("too-long");
    expect(cardNote(slow)).toBe(OVER_100_YEARS);
  });

  it("an extra payment can turn never into a date", () => {
    const stuck: CardTerms = { ...card, payment: { kind: "fixed", cents: 90_00 } };
    const before = check(stuck);
    const after = check(stuck, { monthly: [{ from: "2027-06-01", cents: 110_00 }] });
    expect(after.outcome).toBe("paid-off");
    // It grows until the extra starts.
    expect(after.rows[4].balanceCents).toBeGreaterThan(5_000_00);
    expect(extraEffect(before, after)).toMatchObject({ oldPayoffDate: null, monthsSaved: null, interestSavedCents: null });
    expect(after.payoffDate).not.toBeNull();
  });

  it("a lump sum far in the future can't run the numbers away", () => {
    const s = check(
      { ...card, balanceCents: 900_000_00, aprPercent: 99, payment: { kind: "fixed", cents: 1_00 } },
      { lumpSums: [{ date: "2099-01-01", cents: 1_00 }] },
    );
    expect(s.outcome).toBe("never");
  });

  it("stands where the payments so far leave it", () => {
    const s = check(card);
    const at = standing(s, "2027-02-01");
    expect(at.paidCount).toBe(2);
    expect(at.balanceCents).toBe(s.rows[1].balanceCents);
    expect(at.interestPaidCents + at.interestLeftCents).toBe(s.totalInterestCents);
  });

  it("refuses bad input", () => {
    expect(() => cardSchedule({ ...card, balanceCents: 0 })).toThrow(/balanceCents/);
    expect(() => cardSchedule({ ...card, aprPercent: -1 })).toThrow(/aprPercent/);
    expect(() => cardSchedule({ ...card, paymentDay: 0 })).toThrow(/paymentDay/);
    expect(() => cardSchedule({ ...card, payment: { kind: "fixed", cents: 1.5 } })).toThrow(/payment/);
  });
});
