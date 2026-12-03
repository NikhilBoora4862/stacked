import { describe, expect, it } from "vitest";
import { leftoverNote, schedulePreview } from "@/lib/schedule-preview";
import type { Plan } from "@/lib/types";

const TODAY = "2026-12-03";

function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: "p",
    provider: "afterpay",
    merchant: "Nike",
    purchaseCents: 10003,
    planType: "pay_in_4",
    startDate: "2026-12-03",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    createdAt: "2026-12-03T00:00:00.000Z",
    ...overrides,
  };
}

const sum = (m: ReturnType<typeof schedulePreview>) =>
  m.chips.reduce((s, c) => s + c.amountCents, 0);

describe("schedulePreview", () => {
  it("puts pay in 4's leftover cents on the first payment", () => {
    const m = schedulePreview(plan(), TODAY);
    expect(m.chips.map((c) => c.amountCents)).toEqual([2503, 2500, 2500, 2500]);
    expect(m.chips.map((c) => c.carriesLeftover)).toEqual([true, false, false, false]);
    expect(sum(m)).toBe(10003);
    expect(m.chips.map((c) => c.dateLabel)).toEqual(["Dec 3", "Dec 17", "Dec 31", "Jan 14, 2027"]);
    expect(leftoverNote(m)).toBe("The first payment includes the extra 3¢.");
  });

  it("has no leftover when the total splits evenly", () => {
    const m = schedulePreview(plan({ purchaseCents: 10000 }), TODAY);
    expect(m.leftoverCents).toBe(0);
    expect(m.chips.every((c) => !c.carriesLeftover)).toBe(true);
    expect(leftoverNote(m)).toBeNull();
  });

  it("follows the engine for 0% monthly: the last payment carries it", () => {
    const m = schedulePreview(
      plan({ planType: "monthly", installmentCount: 3, purchaseCents: 10000, aprPercent: 0 }),
      TODAY,
    );
    expect(m.chips.map((c) => c.amountCents)).toEqual([3333, 3333, 3334]);
    expect(m.leftoverOn).toBe("last");
    expect(leftoverNote(m)).toBe("The last payment includes the extra 1¢.");
  });

  it("never calls amortization rounding leftover cents", () => {
    const m = schedulePreview(
      plan({ planType: "monthly", installmentCount: 12, purchaseCents: 120000, aprPercent: 15 }),
      TODAY,
    );
    expect(m.totalInterestCents).toBeGreaterThan(0);
    expect(m.leftoverCents).toBe(0);
    expect(leftoverNote(m)).toBeNull();
  });

  it("shows six chips and counts the rest, exact to the cent", () => {
    const p = plan({ planType: "monthly", installmentCount: 12, purchaseCents: 99999, aprPercent: 0 });
    const m = schedulePreview(p, TODAY);
    expect(m.count).toBe(12);
    expect(m.chips).toHaveLength(6);
    expect(m.hiddenCount).toBe(6);
    expect(schedulePreview(p, TODAY, 12).chips.reduce((s, c) => s + c.amountCents, 0)).toBe(99999);
  });

  it("has one chip and no leftover for pay in 30", () => {
    const m = schedulePreview(plan({ planType: "pay_in_30", installmentCount: 1 }), TODAY);
    expect(m.chips).toHaveLength(1);
    expect(m.chips[0].amountCents).toBe(10003);
    expect(m.leftoverCents).toBe(0);
  });
});
