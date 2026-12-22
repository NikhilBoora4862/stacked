import { describe, expect, it } from "vitest";
import { buildDemoData, demoItems } from "@/lib/demo";
import { summarizeDebt } from "@/lib/debts";
import { comparePayoff, payoffPlan, plannerDebt, plannerDebts, plannerPlan } from "@/lib/payoff";
import { generatePayments, generateSchedule } from "@/lib/schedule";
import type { CardDebt, LoanDebt, Plan } from "@/lib/types";

const TODAY = "2026-12-22";
const base = { monthlyExtras: [], lumpSums: [], createdAt: "2026-01-01T00:00:00.000Z" };
const loan = (id: string, patch: Partial<LoanDebt> = {}): LoanDebt => ({
  ...base, id, type: "auto", name: id, amountCents: 25_000_00, aprPercent: 6, termMonths: 60, startDate: "2025-01-10", paymentDay: 5, ...patch,
});
const card = (id: string, patch: Partial<CardDebt> = {}): CardDebt => ({
  ...base, id, type: "card", name: id, amountCents: 3_000_00, aprPercent: 24, startDate: TODAY, paymentDay: 15, payment: { kind: "fixed", cents: 120_00 }, ...patch,
});
const plan = (id: string, patch: Partial<Plan> = {}): Plan => ({
  id, provider: "klarna", merchant: id, purchaseCents: 200_00, planType: "pay_in_4", startDate: TODAY, installmentCount: 4, firstPaymentAtPurchase: true, createdAt: "2026-12-22T00:00:00.000Z", ...patch,
});
const item = (p: Plan) => ({ plan: p, payments: generatePayments(p) });

describe("the plan as it is", () => {
  it.each([
    ["a loan", loan("a")],
    ["a mortgage with escrow", loan("m", { type: "mortgage", amountCents: 300_000_00, aprPercent: 6.5, termMonths: 360, escrowCents: 310_00, pmiCents: 85_00 })],
    ["a 0% loan whose last payment differs", loan("z", { aprPercent: 0, amountCents: 10_000_00, termMonths: 12, startDate: "2026-12-01" })],
    ["saved extras", loan("e", { monthlyExtras: [{ from: "2026-06-01", cents: 75_00 }], lumpSums: [{ date: "2027-04-01", cents: 1_000_00 }] })],
    ["a card", card("c")],
    ["a card on the minimum", card("n", { payment: { kind: "minimum" } })],
    ["a card with a one-time payment", card("l", { lumpSums: [{ date: "2027-03-01", cents: 500_00 }] })],
  ])("matches %s's own schedule to the cent", (_, debt) => {
    const s = summarizeDebt(debt, TODAY);
    const p = payoffPlan([plannerDebt(debt, TODAY)!], 0, null);
    expect(p.debtFreeDate).toBe(s.payoffDate);
    expect(p.interestCents).toBe(s.interestLeftCents);
  });

  it("a BNPL plan ends on its last due date, with its own interest", () => {
    const zero = item(plan("shoes"));
    expect(plannerPlan(zero, TODAY)).toMatchObject({ balanceCents: 200_00, aprPercent: 0 });
    expect(payoffPlan([plannerPlan(zero, TODAY)!], 0, null)).toMatchObject({ debtFreeDate: "2027-02-02", interestCents: 0 });
    const laptop = plan("laptop", { provider: "affirm", planType: "monthly", purchaseCents: 1_299_00, installmentCount: 12, aprPercent: 15, firstPaymentAtPurchase: false });
    const p = plannerPlan(item(laptop), TODAY)!;
    const result = payoffPlan([p], 0, null);
    expect(result.debtFreeDate).toBe("2027-12-22");
    // Due on the same day a month on; the first window ends the day before.
    expect(Math.abs(result.interestCents - generateSchedule(laptop).totalInterestCents)).toBeLessThan(20_00);
  });

  it("counts overdue payments in the first month, and leaves out what's paid", () => {
    const late = item(plan("late", { startDate: "2026-12-01" }));
    late.payments[0] = { ...late.payments[0], status: "paid" };
    const p = plannerPlan(late, TODAY)!;
    expect(p.balanceCents).toBe(150_00);
    expect(p.due(0, 150_00)).toBe(Infinity);
    late.payments = late.payments.map((x) => ({ ...x, status: "paid" as const }));
    expect(plannerPlan(late, TODAY)).toBeNull();
  });
});

describe("the two orders", () => {
  const debts = [loan("big car"), loan("small", { amountCents: 2_000_00, aprPercent: 5, termMonths: 24, startDate: "2026-11-10" }), card("card")];
  const all = plannerDebts(debts, [item(plan("shoes", { purchaseCents: 900_00, planType: "monthly", installmentCount: 24, firstPaymentAtPurchase: false }))], TODAY);

  it("highest interest first starts with the card; a 0% plan goes last", () => {
    const p = payoffPlan(all, 200_00, "highest-interest");
    expect(p.order[0].id).toBe("card");
    // Nothing extra reaches the 0% plan while anything with interest is
    // open: it ends on its own last due date, not a day sooner.
    const ends = (strategy: Parameters<typeof payoffPlan>[2]) =>
      payoffPlan(all, strategy ? 200_00 : 0, strategy).order.find((o) => o.id === "plan-shoes")!.date;
    expect(ends("highest-interest")).toBe(ends(null));
    expect(ends("smallest-balance") < ends(null)).toBe(true);
  });

  it("smallest balance first starts with the smallest", () => {
    expect(payoffPlan(all, 200_00, "smallest-balance").order[0].id).toBe("plan-shoes");
  });

  it("highest interest first never costs more interest, and both beat no plan", () => {
    for (const extra of [0, 50_00, 200_00, 1_000_00]) {
      const c = comparePayoff(all, extra);
      expect(c.savedByInterestFirstCents!).toBeGreaterThanOrEqual(0);
      for (const p of Object.values(c.plans)) {
        expect(p.order).toHaveLength(4);
        expect(p.interestCents).toBeLessThanOrEqual(c.asIs.interestCents);
        expect(p.debtFreeDate! <= c.asIs.debtFreeDate!).toBe(true);
        expect([...p.order].map((o) => o.date).sort()).toEqual(p.order.map((o) => o.date));
      }
    }
  });

  it("more extra is never slower", () => {
    let last = Infinity;
    for (const extra of [0, 25_00, 100_00, 500_00, 5_000_00]) {
      const { interestCents } = payoffPlan(all, extra, "highest-interest");
      expect(interestCents).toBeLessThanOrEqual(last);
      last = interestCents;
    }
  });

  it("two equal 0% debts and an extra: worked by hand", () => {
    // $100 each at $10 a month, $30 extra. Month 1: 10 + 10 + 30, and so on:
    // $50 a month against $200 is 4 months.
    const z = (id: string) => loan(id, { aprPercent: 0, amountCents: 100_00, termMonths: 10, startDate: "2026-12-01", paymentDay: 28 });
    const p = payoffPlan(plannerDebts([z("a"), z("b")], [], TODAY), 30_00, "smallest-balance");
    expect(p.debtFreeDate).toBe("2027-04-28");
    expect(p.order.map((o) => o.date)).toEqual(["2027-03-28", "2027-04-28"]);
    expect(p.interestCents).toBe(0);
  });
});

describe("a card that never ends", () => {
  const never = card("never", { amountCents: 5_000_00, payment: { kind: "fixed", cents: 90_00 } });
  it("says so instead of looping, and an extra fixes it", () => {
    const all = plannerDebts([never, loan("car")], [], TODAY);
    expect(comparePayoff(all, 0).asIs.debtFreeDate).toBeNull();
    expect(payoffPlan(all, 100_00, "highest-interest").debtFreeDate).not.toBeNull();
    // Even with no extra, the car's payment moves over once it's paid off.
    expect(payoffPlan(all, 0, "highest-interest").debtFreeDate).not.toBeNull();
    expect(payoffPlan(plannerDebts([never], [], TODAY), 0, "highest-interest")).toMatchObject({ debtFreeDate: null, order: [] });
  });
});

it("handles the sample data, and nothing at all", () => {
  const all = plannerDebts(buildDemoData(TODAY).debts!, demoItems(TODAY).items, TODAY);
  expect(all).toHaveLength(9);
  expect(comparePayoff(all, 100_00).plans["highest-interest"].order[0].name).toBeTruthy();
  expect(payoffPlan([], 100_00, "highest-interest")).toEqual({ order: [], debtFreeDate: null, interestCents: 0 });
});
