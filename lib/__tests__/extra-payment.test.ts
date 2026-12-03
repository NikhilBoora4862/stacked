import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { comingUp } from "@/lib/coming-up";
import { buildDashboard } from "@/lib/dashboard";
import { StackedDB } from "@/lib/db";
import {
  allocateExtra,
  applyExtras,
  EXTRA_OVER_MESSAGE,
  EXTRA_ZERO_MESSAGE,
  extraChips,
  extraToastTitle,
  previewExtra,
  remainingCents,
  validateExtra,
} from "@/lib/extra-payment";
import { paymentsForPlan, payoff, summarizePlan } from "@/lib/plan-payments";
import {
  addExtraPayment,
  addPlan,
  deleteExtraPayment,
  setPaymentStatus,
} from "@/lib/repo";
import { paycheckCommitment } from "@/lib/schedule";
import type {
  ExtraPayment,
  Payment,
  PaymentStatusOverride,
  Plan,
} from "@/lib/types";

// Pay in 4, $100: $25 on Mar 6, Mar 20, Apr 3 and Apr 17.
function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: "a",
    provider: "afterpay",
    merchant: "Nike",
    purchaseCents: 10000,
    planType: "pay_in_4",
    startDate: "2026-03-06",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    createdAt: "2026-03-06T12:00:00.000Z",
    ...overrides,
  };
}

let seq = 0;
/** An extra payment split against `payments`, as the app stores it. */
function extra(
  payments: Payment[],
  cents: number,
  date = "2026-03-10",
): ExtraPayment {
  seq += 1;
  return {
    id: `x${seq}`,
    planId: payments[0].planId,
    kind: "extra",
    amountCents: cents,
    date,
    allocations: allocateExtra(payments, cents),
    createdAt: `2026-03-10T12:00:${String(seq).padStart(2, "0")}.000Z`,
  };
}

/** The plan's payments with `cents` applied as one extra payment. */
function withExtra(
  p: Plan,
  cents: number,
  overrides: PaymentStatusOverride[] = [],
) {
  const before = paymentsForPlan(p, overrides);
  const x = extra(before, cents);
  return { before, x, after: paymentsForPlan(p, overrides, [x]) };
}

const amounts = (payments: Payment[]) => payments.map((p) => p.amountCents);
const statuses = (payments: Payment[]) => payments.map((p) => p.status);
const paid0: PaymentStatusOverride[] = [
  { planId: "a", index: 0, status: "paid", paidAt: "2026-03-06" },
];

describe("extra payments: allocation", () => {
  it("a partial extra comes off the last payment only", () => {
    const { after } = withExtra(plan(), 1000, paid0);
    expect(amounts(after)).toEqual([2500, 2500, 2500, 1500]);
    expect(statuses(after)).toEqual(["paid", "upcoming", "upcoming", "upcoming"]);
    expect(after[3].scheduledCents).toBe(2500);
    expect(after[2].scheduledCents).toBeUndefined();
    expect(remainingCents(after)).toBe(6500);
  });

  it("an extra covering several payments works backward from the last", () => {
    const { x, after } = withExtra(plan(), 6000, paid0);
    expect(x.allocations).toEqual([
      { index: 3, cents: 2500 },
      { index: 2, cents: 2500 },
      { index: 1, cents: 1000 },
    ]);
    expect(amounts(after)).toEqual([2500, 1500, 0, 0]);
    // A payment at $0 counts as covered: paid, on the extra payment's date.
    expect(statuses(after)).toEqual(["paid", "upcoming", "paid", "paid"]);
    expect(after[3]).toMatchObject({ coveredByExtra: true, paidAt: "2026-03-10" });
    expect(summarizePlan(after).paidCount).toBe(3);
  });

  it("skips payments already marked paid", () => {
    const overrides: PaymentStatusOverride[] = [
      { planId: "a", index: 3, status: "paid", paidAt: "2026-03-06" },
    ];
    const { x } = withExtra(plan(), 3000, overrides);
    expect(x.allocations).toEqual([
      { index: 2, cents: 2500 },
      { index: 1, cents: 500 },
    ]);
  });

  it("an exact payoff covers every payment and the plan is paid off", () => {
    const { after } = withExtra(plan(), 7500, paid0);
    expect(amounts(after)).toEqual([2500, 0, 0, 0]);
    expect(remainingCents(after)).toBe(0);
    const done = payoff(after);
    // The plan's total stays what was scheduled.
    expect(done).toMatchObject({ totalCents: 10000, count: 4, lateCount: 0 });
    expect(summarizePlan(after).totalCents).toBe(10000);
  });

  it("splits odd cents exactly: $10.01 across $33.33 payments", () => {
    const p = plan({ purchaseCents: 13332 });
    expect(amounts(paymentsForPlan(p, []))).toEqual([3333, 3333, 3333, 3333]);
    const { after } = withExtra(p, 1001);
    expect(amounts(after)).toEqual([3333, 3333, 3333, 2332]);

    const two = withExtra(p, 4000).after;
    expect(amounts(two)).toEqual([3333, 3333, 2666, 0]);
    expect(remainingCents(two)).toBe(13332 - 4000);
  });

  it("a second extra builds on the first", () => {
    const p = plan();
    const first = extra(paymentsForPlan(p, paid0), 1000);
    const between = paymentsForPlan(p, paid0, [first]);
    const second = extra(between, 2000);
    expect(second.allocations).toEqual([
      { index: 3, cents: 1500 },
      { index: 2, cents: 500 },
    ]);
    // Applied in the order they were made, whatever order they're stored in.
    const after = paymentsForPlan(p, paid0, [second, first]);
    expect(amounts(after)).toEqual([2500, 2500, 2000, 0]);
  });

  it("doesn't mutate the payments it's given", () => {
    const { before, x } = withExtra(plan(), 1000);
    const copy = structuredClone(before);
    applyExtras(before, [x]);
    expect(before).toEqual(copy);
  });

  it("works on a monthly plan's uneven last payment", () => {
    // $100 over 3 months at 0%: 3333, 3333, 3334 (the engine's leftover cent
    // goes on the last).
    const p = plan({
      planType: "monthly",
      installmentCount: 3,
      firstPaymentAtPurchase: false,
    });
    const { after } = withExtra(p, 3334);
    expect(amounts(after)).toEqual([3333, 3333, 0]);
  });
});

describe("extra payments: validation", () => {
  it("rejects zero, negative, and non-numbers", () => {
    for (const cents of [0, -1, -2500, null, 1.5, Number.NaN]) {
      expect(validateExtra(cents, 7500)).toEqual({
        ok: false,
        reason: "zero",
        message: EXTRA_ZERO_MESSAGE,
      });
    }
    expect(EXTRA_ZERO_MESSAGE).toBe("Enter an amount above $0.00.");
  });

  it("rejects more than what's left", () => {
    expect(validateExtra(7501, 7500)).toEqual({
      ok: false,
      reason: "over",
      message: EXTRA_OVER_MESSAGE,
    });
    expect(EXTRA_OVER_MESSAGE).toBe(
      "That's more than what's left. Use Pay off in full.",
    );
  });

  it("accepts up to the balance, flagging an exact payoff", () => {
    expect(validateExtra(1, 7500)).toEqual({ ok: true, cents: 1, payoff: false });
    expect(validateExtra(7500, 7500)).toEqual({
      ok: true,
      cents: 7500,
      payoff: true,
    });
  });

  it("allocateExtra refuses an overpay or nothing, so neither is stored", () => {
    const payments = paymentsForPlan(plan(), paid0);
    expect(() => allocateExtra(payments, 7501)).toThrow(EXTRA_OVER_MESSAGE);
    expect(() => allocateExtra(payments, 0)).toThrow(EXTRA_ZERO_MESSAGE);
    expect(() => allocateExtra(payments, -100)).toThrow(EXTRA_ZERO_MESSAGE);
  });
});

describe("extra payments: preview", () => {
  it("shows each remaining payment before and after, and the summary", () => {
    const payments = paymentsForPlan(plan(), paid0);
    const pv = previewExtra(payments, 3000);
    expect(pv.rows).toEqual([
      { index: 1, dueDate: "2026-03-20", beforeCents: 2500, afterCents: 2500, covered: false },
      { index: 2, dueDate: "2026-04-03", beforeCents: 2500, afterCents: 2000, covered: false },
      { index: 3, dueDate: "2026-04-17", beforeCents: 2500, afterCents: 0, covered: true },
    ]);
    expect(pv).toMatchObject({
      leftAfterCents: 4500,
      paymentsLeft: 2,
      lastPayment: { amountCents: 2000, dueDate: "2026-04-03" },
      finishes: "2026-04-03",
    });
  });

  it("an empty or invalid amount changes nothing; an overpay previews the payoff", () => {
    const payments = paymentsForPlan(plan(), paid0);
    for (const cents of [0, -5, Number.NaN]) {
      expect(previewExtra(payments, cents)).toMatchObject({
        leftAfterCents: 7500,
        paymentsLeft: 3,
        finishes: "2026-04-17",
      });
    }
    expect(previewExtra(payments, 99999)).toMatchObject({
      leftAfterCents: 0,
      paymentsLeft: 0,
      lastPayment: null,
      finishes: null,
    });
  });

  it("offers $10, $25, $50 under the balance, then Pay off", () => {
    expect(extraChips(7500).map((c) => c.label)).toEqual([
      "$10",
      "$25",
      "$50",
      "Pay off $75.00",
    ]);
    expect(extraChips(3000).map((c) => c.label)).toEqual([
      "$10",
      "$25",
      "Pay off $30.00",
    ]);
    expect(extraChips(0)).toEqual([]);
  });

  it("titles the Undo toast", () => {
    expect(extraToastTitle(2500, false)).toBe("Extra payment of $25.00 applied");
    expect(extraToastTitle(7500, true)).toBe("Plan paid off");
  });
});

describe("extra payments: everywhere else uses the derived schedule", () => {
  const TODAY = "2026-03-12";

  it("dashboard totals, Coming up and the paycheck drop by the extra", () => {
    const p = plan();
    const before = paymentsForPlan(p, paid0);
    const { after } = withExtra(p, 3000, paid0);

    const dashBefore = buildDashboard([{ plan: p, payments: before }], TODAY);
    const dashAfter = buildDashboard([{ plan: p, payments: after }], TODAY);
    expect(dashBefore.totalOwedCents).toBe(7500);
    expect(dashAfter.totalOwedCents).toBe(4500);
    expect(dashAfter.activePlanCount).toBe(1);

    // Coming up: the covered last payment is gone, the one before is smaller.
    const rows = comingUp([{ plan: p, payments: after }], TODAY, { limit: 10 })
      .flatMap((g) => g.rows)
      .map((r) => [r.payment.dueDate, r.payment.amountCents]);
    expect(rows).toEqual([
      ["2026-03-20", 2500],
      ["2026-04-03", 2000],
    ]);

    const schedule = {
      frequency: "biweekly" as const,
      nextPayDate: "2026-03-13",
      netPayCents: 100000,
    };
    const committed = (payments: Payment[]) =>
      paycheckCommitment(payments, schedule, TODAY, 3).map((c) => c.committedCents);
    expect(committed(before)).toEqual([2500, 2500, 2500]);
    expect(committed(after)).toEqual([2500, 2000, 0]);
  });

  it("a paid-off plan leaves nothing owed or coming up", () => {
    const p = plan();
    const { after } = withExtra(p, 7500, paid0);
    const dash = buildDashboard([{ plan: p, payments: after }], TODAY);
    expect(dash.totalOwedCents).toBe(0);
    expect(dash.activePlanCount).toBe(0);
    expect(comingUp([{ plan: p, payments: after }], TODAY)).toEqual([]);
  });
});

describe("extra payments: storage and Undo", () => {
  let db: StackedDB;
  let n = 0;
  beforeEach(async () => {
    db = new StackedDB(`extra-${n++}`);
    await db.open();
  });
  afterEach(async () => {
    await db.delete();
  });

  async function derived(id = "a") {
    const p = await db.plans.get(id);
    if (!p) throw new Error("no plan");
    const [overrides, extras] = await Promise.all([
      db.paymentStatuses.where("planId").equals(id).toArray(),
      db.extraPayments.where("planId").equals(id).toArray(),
    ]);
    return paymentsForPlan(p, overrides, extras);
  }

  it("Undo deletes the record and restores the exact schedule", async () => {
    await addPlan(plan(), db);
    await setPaymentStatus("a", 0, "paid", db, "2026-03-06");
    const original = await derived();

    const x = extra(original, 6000);
    await addExtraPayment(x, db);
    expect(amounts(await derived())).toEqual([2500, 1500, 0, 0]);
    // The plan itself and its stored statuses are untouched.
    expect(await db.plans.get("a")).toEqual(plan());
    expect(await db.paymentStatuses.count()).toBe(1);

    await deleteExtraPayment(x.id, db);
    expect(await derived()).toEqual(original);
    expect(await db.extraPayments.count()).toBe(0);
  });

  it("Undo of a payoff brings the plan back to unpaid", async () => {
    await addPlan(plan(), db);
    const original = await derived();
    const x = extra(original, remainingCents(original));
    await addExtraPayment(x, db);
    expect(payoff(await derived())).not.toBeNull();

    await deleteExtraPayment(x.id, db);
    expect(payoff(await derived())).toBeNull();
    expect(await derived()).toEqual(original);
  });
});
