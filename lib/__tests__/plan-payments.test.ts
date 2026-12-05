import { describe, expect, it } from "vitest";
import {
  payoff,
  payoffTimeliness,
  applyStatuses,
  editImpact,
  filterPlans,
  isOverdue,
  lastPaymentLine,
  paymentsForPlan,
  summarizePlan,
} from "@/lib/plan-payments";
import { generatePayments } from "@/lib/schedule";
import type { PaymentStatusOverride, Plan } from "@/lib/types";

function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: "a",
    provider: "afterpay",
    merchant: "Nike",
    purchaseCents: 10003,
    planType: "pay_in_4",
    startDate: "2026-03-06",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    createdAt: "2026-03-06T12:00:00.000Z",
    ...overrides,
  };
}

const o = (
  index: number,
  status: "paid" | "missed",
  paidAt?: string,
  planId = "a",
): PaymentStatusOverride => ({ planId, index, status, paidAt });

describe("applyStatuses", () => {
  it("merges statuses by index and leaves the rest upcoming", () => {
    const ps = applyStatuses(generatePayments(plan()), [
      o(0, "paid", "2026-03-06"),
      o(2, "missed"),
    ]);
    expect(ps.map((p) => p.status)).toEqual([
      "paid",
      "upcoming",
      "missed",
      "upcoming",
    ]);
    expect(ps[0].paidAt).toBe("2026-03-06");
    expect(ps[2].paidAt).toBeUndefined();
  });

  it("ignores overrides with an out-of-range index", () => {
    const ps = applyStatuses(generatePayments(plan()), [o(7, "paid"), o(-1, "paid")]);
    expect(ps.every((p) => p.status === "upcoming")).toBe(true);
  });

  it("doesn't change dates or amounts and doesn't mutate input", () => {
    const base = generatePayments(plan());
    const ps = applyStatuses(base, [o(1, "paid", "2026-03-20")]);
    expect(ps.map((p) => [p.dueDate, p.amountCents])).toEqual(
      base.map((p) => [p.dueDate, p.amountCents]),
    );
    expect(base[1].status).toBe("upcoming");
  });
});

describe("paymentsForPlan", () => {
  it("only applies overrides belonging to this plan", () => {
    const ps = paymentsForPlan(plan(), [o(0, "paid", "2026-03-06", "other")]);
    expect(ps[0].status).toBe("upcoming");
  });

  it("follows the regenerated schedule after an edit", () => {
    const edited = plan({ purchaseCents: 20000, startDate: "2026-04-01" });
    const ps = paymentsForPlan(edited, [o(0, "paid", "2026-03-06")]);
    expect(ps[0]).toMatchObject({
      status: "paid",
      dueDate: "2026-04-01",
      amountCents: 5000,
    });
  });
});

describe("editImpact", () => {
  it("keeps statuses when the installment count is unchanged", () => {
    expect(editImpact(plan(), plan({ purchaseCents: 1 }), 3)).toEqual({
      keepStatuses: true,
      needsConfirm: false,
      clearedCount: 0,
    });
  });

  it("keeps statuses when plan type changes but count doesn't", () => {
    const monthly4 = plan({ planType: "monthly", installmentCount: 4, aprPercent: 0 });
    expect(editImpact(plan(), monthly4, 2).keepStatuses).toBe(true);
  });

  it("asks before clearing when the count changes and statuses exist", () => {
    const monthly6 = plan({ planType: "monthly", installmentCount: 6, aprPercent: 0 });
    expect(editImpact(plan(), monthly6, 2)).toEqual({
      keepStatuses: false,
      needsConfirm: true,
      clearedCount: 2,
    });
  });

  it("doesn't ask when the count changes but nothing is marked", () => {
    const monthly6 = plan({ planType: "monthly", installmentCount: 6, aprPercent: 0 });
    expect(editImpact(plan(), monthly6, 0)).toEqual({
      keepStatuses: false,
      needsConfirm: false,
      clearedCount: 0,
    });
  });
});

describe("summarizePlan / isOverdue", () => {
  it("summarizes paid count, remaining, and next unpaid payment", () => {
    const ps = paymentsForPlan(plan(), [o(0, "paid"), o(1, "missed")]);
    const s = summarizePlan(ps);
    expect(s).toMatchObject({
      paidCount: 1,
      totalCount: 4,
      totalCents: 10003,
      remainingCents: 7500,
    });
    expect(s.nextPayment?.dueDate).toBe("2026-03-20"); // the missed one
  });

  it("a fully paid plan has nothing remaining", () => {
    const ps = paymentsForPlan(plan(), [0, 1, 2, 3].map((i) => o(i, "paid")));
    const s = summarizePlan(ps);
    expect(s.remainingCents).toBe(0);
    expect(s.nextPayment).toBeUndefined();
  });

  it("only upcoming payments before today are overdue", () => {
    const [p0] = generatePayments(plan());
    expect(isOverdue(p0, "2026-03-07")).toBe(true);
    expect(isOverdue(p0, "2026-03-06")).toBe(false);
    expect(isOverdue({ ...p0, status: "missed" }, "2026-03-07")).toBe(false);
    expect(isOverdue({ ...p0, status: "paid" }, "2026-03-07")).toBe(false);
  });
});

describe("filterPlans", () => {
  const make = (id: string, merchant: string, provider: Plan["provider"]) => ({
    plan: { ...plan(), id, merchant, provider },
  });
  const items = [
    make("1", "Nike", "afterpay"),
    make("2", "Café Luna", "klarna"),
    make("3", "Apple", "affirm"),
    make("4", "Target", "paypal"),
  ];
  const ids = (q: string) => filterPlans(items, q).map((i) => i.plan.id);

  it("matches the store or the provider, ignoring case", () => {
    expect(ids("nike")).toEqual(["1"]);
    expect(ids("KLARNA")).toEqual(["2"]);
    expect(ids("pay in 4")).toEqual(["4"]);
  });

  it("matches every word, in any order, across store and provider", () => {
    expect(ids("afterpay nike")).toEqual(["1"]);
    expect(ids("nike klarna")).toEqual([]);
  });

  it("ignores accents and extra spaces", () => {
    expect(ids("  cafe   ")).toEqual(["2"]);
    expect(ids("café")).toEqual(["2"]);
  });

  it("matches part of a word", () => {
    expect(ids("app")).toEqual(["3"]);
    expect(ids("a")).toEqual(["1", "2", "3", "4"]);
  });

  it("returns everything for an empty query, and nothing for no match", () => {
    expect(ids("")).toEqual(["1", "2", "3", "4"]);
    expect(ids("   ")).toEqual(["1", "2", "3", "4"]);
    expect(ids("zzz")).toEqual([]);
  });
});

describe("payoff", () => {
  const pays = (rows: [string, number, "paid" | "upcoming" | "missed", string?][]) =>
    rows.map(([dueDate, amountCents, status, paidAt], i) => ({
      id: `p-${i}`,
      planId: "p",
      dueDate,
      amountCents,
      status,
      ...(paidAt ? { paidAt } : {}),
    }));

  it("is null until every payment is paid", () => {
    expect(payoff([])).toBeNull();
    expect(
      payoff(pays([["2026-03-01", 2500, "paid", "2026-03-01"], ["2026-03-15", 2500, "upcoming"]])),
    ).toBeNull();
    expect(payoff(pays([["2026-03-01", 2500, "missed"]]))).toBeNull();
  });

  it("totals the plan to the cent and counts late payments", () => {
    const p = payoff(
      pays([
        ["2026-03-01", 2501, "paid", "2026-03-01"],
        ["2026-03-15", 2500, "paid", "2026-03-16"],
        ["2026-03-29", 2500, "paid", "2026-03-20"],
        ["2026-04-12", 2500, "paid"],
      ]),
    );
    expect(p).toEqual({ totalCents: 10001, count: 4, lateCount: 1 });
  });

  it.each([
    [{ totalCents: 1, count: 4, lateCount: 0 }, "All on time"],
    [{ totalCents: 1, count: 1, lateCount: 0 }, "Paid on time"],
    [{ totalCents: 1, count: 1, lateCount: 1 }, "Paid late"],
    [{ totalCents: 1, count: 4, lateCount: 1 }, "1 payment late"],
    [{ totalCents: 1, count: 4, lateCount: 2 }, "2 of 4 payments late"],
  ])("%o → %s", (p, text) => {
    expect(payoffTimeliness(p)).toBe(text);
  });
});

describe("lastPaymentLine", () => {
  it("names the day the final payment is due", () => {
    // Pay in 4 from Mar 6: Mar 6, Mar 20, Apr 3, Apr 17.
    expect(lastPaymentLine(generatePayments(plan()), "2026-03-10")).toBe("Last payment Apr 17");
    expect(lastPaymentLine(generatePayments(plan()), "2025-12-01")).toBe(
      "Last payment Apr 17, 2026",
    );
    expect(lastPaymentLine([], "2026-03-10")).toBeUndefined();
  });
});
