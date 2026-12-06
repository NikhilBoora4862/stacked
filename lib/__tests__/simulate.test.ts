import { describe, expect, it } from "vitest";
import { buildStatTiles } from "@/lib/dashboard";
import { demoItems, demoSubscriptions } from "@/lib/demo";
import { generatePayments } from "@/lib/schedule";
import { validatePlanForm } from "@/lib/plan-form";
import {
  addPlanValues,
  defaultCheckValues,
  leftLabel,
  parseCheckForm,
  PREVIEW_PLAN_ID,
  scheduleLine,
  SIM_WEEKS,
  simulatePlan,
  simulationSentence,
  weekLabel,
  withProvider,
  type CheckFormValues,
} from "@/lib/simulate";
import type { Payment, PaySchedule, Plan, Subscription } from "@/lib/types";

// Monday Nov 30 2026; paid every other Friday from Dec 4, $1,000 a check.
// The checks: Dec 4 (covers Dec 4–17) and Dec 18 (Dec 18–31).
const TODAY = "2026-11-30";
const SCHEDULE: PaySchedule = {
  frequency: "biweekly",
  nextPayDate: "2026-12-04",
  netPayCents: 100000,
};

function plan(fields: Partial<Plan> = {}): Plan {
  return {
    id: "p",
    provider: "afterpay",
    merchant: "Store",
    purchaseCents: 50000,
    planType: "pay_in_4",
    startDate: "2026-12-04",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    createdAt: "2026-11-30T12:00:00.000Z",
    ...fields,
  };
}

function existing(id: string, dueDate: string, amountCents: number, status: Payment["status"] = "upcoming") {
  const p = plan({ id, provider: "klarna" });
  return {
    plan: p,
    payments: [{ id: `${id}-0`, planId: id, dueDate, amountCents, status }],
  };
}

function sub(fields: Partial<Subscription> = {}): Subscription {
  return {
    id: "s",
    name: "Netflix",
    priceCents: 1549,
    cycle: "monthly",
    nextRenewal: "2026-12-10",
    status: "active",
    isTrial: false,
    category: "streaming",
    priceHistory: [{ date: "2026-01-10", priceCents: 1549 }],
    createdAt: "2026-01-10T12:00:00.000Z",
    ...fields,
  };
}

const run = (p: Plan | null, more: Partial<Parameters<typeof simulatePlan>[0]> = {}) =>
  simulatePlan({ items: [], subscriptions: [], schedule: SCHEDULE, plan: p, today: TODAY, ...more });

describe("simulatePlan: the empty state", () => {
  it("with nothing entered and nothing stored, before and after are the same full checks", () => {
    const sim = run(null);
    expect(sim.plan).toBeNull();
    expect(sim.payments).toEqual([]);
    expect(sim.totalInterestCents).toBe(0);
    expect(sim.paychecks).toHaveLength(2);
    for (const c of sim.paychecks!) {
      expect(c.before).toEqual({ bnplCents: 0, leftCents: 100000, percentOfPay: 0 });
      expect(c.after).toEqual(c.before);
      expect(c.addedCents).toBe(0);
      expect(c.subscriptionCents).toBe(0);
    }
    expect(sim.weeks).toHaveLength(SIM_WEEKS);
    expect(sim.weeks.every((w) => w.afterCents === 0)).toBe(true);
    expect(simulationSentence(sim, TODAY)).toBeNull();
  });

  it("with no pay schedule there are no paychecks and no sentence, but the weeks still count", () => {
    const sim = run(plan(), { schedule: null });
    expect(sim.paychecks).toBeNull();
    expect(simulationSentence(sim, TODAY)).toBeNull();
    expect(sim.weeks.reduce((s, w) => s + w.addedCents, 0)).toBe(37500); // Dec 4, Dec 18, Jan 1
  });

  it("with no pay schedule and no plan, the weeks are all zero", () => {
    const sim = run(null, { schedule: null });
    expect(sim.weeks.map((w) => w.afterCents)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("a check with no take-home pay reads 0%, never a division by zero", () => {
    const sim = run(plan(), { schedule: { ...SCHEDULE, netPayCents: 0 } });
    expect(sim.paychecks![0].after.percentOfPay).toBe(0);
    expect(sim.paychecks![0].addedPercentOfPay).toBe(0);
    expect(sim.paychecks![0].after.leftCents).toBe(-12500);
  });
});

describe("simulatePlan: payments and paydays", () => {
  it("returns the plan's payments, as Add plan would schedule them", () => {
    const sim = run(plan());
    expect(sim.payments).toEqual(
      generatePayments({ ...plan(), id: PREVIEW_PLAN_ID }),
    );
    expect(sim.payments.every((p) => p.planId === PREVIEW_PLAN_ID)).toBe(true);
    expect(sim.plan?.id).toBe(PREVIEW_PLAN_ID);
  });

  it("a payment due on a payday counts against that check, not the one before", () => {
    // Dec 4 and Dec 18 are both paydays.
    const sim = run(plan({ startDate: "2026-12-04" }));
    const [first, second] = sim.paychecks!;
    expect(first.addedCents).toBe(12500); // Dec 4
    expect(second.addedCents).toBe(12500); // Dec 18
    expect(first.after.bnplCents).toBe(12500);
    expect(first.after.leftCents).toBe(87500);
  });

  it("a payment the day before payday still comes out of the earlier check", () => {
    // Dec 17 (day before the Dec 18 payday), then Dec 31 (day before Jan 1).
    const sim = run(plan({ startDate: "2026-12-17" }));
    const [first, second] = sim.paychecks!;
    expect(first.addedCents).toBe(12500);
    expect(second.addedCents).toBe(12500);
  });

  it("a payment before the first payday comes from money on hand, not a check", () => {
    // Nov 30 (today), Dec 14, Dec 28, Jan 11.
    const sim = run(plan({ startDate: TODAY }));
    expect(sim.beforePaydayCents).toBe(12500);
    expect(sim.paychecks!.map((c) => c.addedCents)).toEqual([12500, 12500]);
  });

  it("keeps the existing plans' numbers as the 'before', overdue on the first check", () => {
    const items = [
      existing("late", "2026-11-20", 3000), // overdue
      existing("soon", "2026-12-10", 4000), // check 1
      existing("paid", "2026-12-11", 9999, "paid"), // ignored
      existing("later", "2026-12-20", 5000), // check 2
    ];
    const sim = run(plan(), { items });
    const [first, second] = sim.paychecks!;
    expect(first.before.bnplCents).toBe(7000);
    expect(first.after.bnplCents).toBe(19500);
    expect(second.before.bnplCents).toBe(5000);
    expect(second.after.bnplCents).toBe(17500);
    expect(first.before.percentOfPay).toBe(7);
    expect(first.after.percentOfPay).toBeCloseTo(19.5);
  });

  it("the 'before' is exactly the dashboard's Left from tile (sample data)", () => {
    for (const today of ["2026-12-01", "2026-12-05", "2027-02-28"]) {
      const { items, paySchedule } = demoItems(today);
      const sim = simulatePlan({
        items,
        subscriptions: demoSubscriptions(today),
        schedule: paySchedule,
        plan: plan({ startDate: today }),
        today,
      });
      const left = buildStatTiles(items, today, paySchedule).find((t) => t.key === "left");
      expect(sim.paychecks![0].before.leftCents).toBe(left?.cents);
    }
  });

  it("adds what each check takes, so after = before + added", () => {
    const sim = run(plan({ purchaseCents: 33333 }), {
      items: [existing("a", "2026-12-05", 1234)],
    });
    for (const c of sim.paychecks!) {
      expect(c.after.bnplCents).toBe(c.before.bnplCents + c.addedCents);
      expect(c.after.leftCents).toBe(c.netPayCents - c.after.bnplCents);
      expect(Number.isInteger(c.after.leftCents)).toBe(true);
    }
  });
});

describe("simulatePlan: rounding to cents", () => {
  it("splits an odd amount into whole cents with the remainder on the first payment", () => {
    const sim = run(plan({ purchaseCents: 10001 }));
    expect(sim.payments.map((p) => p.amountCents)).toEqual([2501, 2500, 2500, 2500]);
    expect(sim.payments.reduce((s, p) => s + p.amountCents, 0)).toBe(10001);
  });

  it("three cents split four ways is refused by the form, never scheduled as zeros", () => {
    const r = parseCheckForm({ ...defaultCheckValues(TODAY), amount: "0.03" }, TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.amount).toMatch(/too small/);
  });

  it("every amount it returns is an integer number of cents", () => {
    const sim = run(
      plan({ planType: "monthly", installmentCount: 7, aprPercent: 29.99, purchaseCents: 123457, firstPaymentAtPurchase: false }),
    );
    const all = [
      ...sim.payments.map((p) => p.amountCents),
      sim.totalInterestCents,
      ...sim.paychecks!.flatMap((c) => [c.addedCents, c.after.leftCents, c.after.bnplCents]),
      ...sim.weeks.flatMap((w) => [w.beforeCents, w.addedCents, w.afterCents]),
    ];
    expect(all.every(Number.isInteger)).toBe(true);
  });
});

describe("simulatePlan: APR", () => {
  // Standard amortization, worked out here independently of the engine.
  function amortize(principal: number, apr: number, n: number) {
    const r = apr / 100 / 12;
    const pmt = Math.round((principal * r) / (1 - Math.pow(1 + r, -n)));
    let balance = principal;
    const out: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      const interest = Math.round(balance * r);
      balance -= pmt - interest;
      out.push(pmt);
    }
    out.push(balance + Math.round(balance * r));
    return out;
  }

  const monthly = (purchaseCents: number, aprPercent: number, installmentCount: number) =>
    plan({ planType: "monthly", purchaseCents, aprPercent, installmentCount, firstPaymentAtPurchase: false, startDate: "2026-11-30" });

  it("$1,200 over 12 months at 15% APR: the standard payment, interest and a final payment that settles it", () => {
    const sim = run(monthly(120000, 15, 12));
    const expected = amortize(120000, 15, 12);
    expect(sim.payments.map((p) => p.amountCents)).toEqual(expected);
    expect(sim.payments[0].amountCents).toBe(10831);
    const total = expected.reduce((s, c) => s + c, 0);
    expect(sim.totalInterestCents).toBe(total - 120000);
    expect(sim.totalInterestCents).toBeGreaterThan(0);
  });

  it("monthly payments start a month after the purchase date, and land in the right check", () => {
    const sim = run(monthly(120000, 15, 12));
    expect(sim.payments[0].dueDate).toBe("2026-12-30");
    expect(sim.paychecks!.map((c) => c.addedCents)).toEqual([0, 10831]);
  });

  it("0% APR has no interest: equal payments, the leftover cents on the last", () => {
    const sim = run(monthly(100000, 0, 3));
    expect(sim.totalInterestCents).toBe(0);
    expect(sim.payments.map((p) => p.amountCents)).toEqual([33333, 33333, 33334]);
  });

  it("a higher APR costs more in total", () => {
    const low = run(monthly(100000, 10, 12)).totalInterestCents;
    const high = run(monthly(100000, 30, 12)).totalInterestCents;
    expect(high).toBeGreaterThan(low);
  });
});

describe("simulatePlan: subscriptions", () => {
  it("counts subscription charges in each check's window", () => {
    // Netflix renews Dec 10 (check 1) and Jan 10 (neither).
    const sim = run(plan(), { subscriptions: [sub()] });
    expect(sim.paychecks!.map((c) => c.subscriptionCents)).toEqual([1549, 0]);
    expect(sim.paychecks![0].leftAfterSubscriptionsCents).toBe(100000 - 12500 - 1549);
  });

  it("leaves paused and cancelled subscriptions out", () => {
    const sim = run(plan(), {
      subscriptions: [sub({ status: "paused" }), sub({ id: "c", status: "cancelled" })],
    });
    expect(sim.paychecks![0].subscriptionCents).toBe(0);
  });

  it("a weekly subscription charges every week of the window", () => {
    const sim = run(null, {
      subscriptions: [sub({ cycle: "weekly", nextRenewal: "2026-12-01", priceCents: 500 })],
    });
    // Dec 8 and Dec 15 in check 1; Dec 22 and Dec 29 in check 2.
    expect(sim.paychecks!.map((c) => c.subscriptionCents)).toEqual([1000, 1000]);
  });
});

describe("simulatePlan: weeks", () => {
  it("six Sunday-start weeks from this week, the new plan beside what's already due", () => {
    const items = [
      existing("a", "2026-12-01", 2000),
      existing("b", "2026-12-02", 3000, "paid"),
      existing("c", "2026-12-07", 1500),
    ];
    const sim = run(plan({ startDate: "2026-12-04" }), { items });
    expect(sim.weeks.map((w) => w.weekStart)).toEqual([
      "2026-11-29",
      "2026-12-06",
      "2026-12-13",
      "2026-12-20",
      "2026-12-27",
      "2027-01-03",
    ]);
    expect(sim.weeks[0]).toEqual({ weekStart: "2026-11-29", beforeCents: 2000, addedCents: 12500, afterCents: 14500 });
    expect(sim.weeks[1]).toEqual({ weekStart: "2026-12-06", beforeCents: 1500, addedCents: 0, afterCents: 1500 });
    expect(sim.weeks.map((w) => w.addedCents)).toEqual([12500, 0, 12500, 0, 12500, 0]);
  });
});

describe("simulationSentence", () => {
  it("names the largest share, and both checks when they tie", () => {
    // $125 from each $1,000 check: 12.5%, shown as 13%.
    expect(simulationSentence(run(plan()), TODAY)).toEqual({
      text: "This would take 13% of your Dec 4 and Dec 18 paychecks.",
      tone: "default",
    });
    const monthly = run(
      plan({ planType: "monthly", installmentCount: 3, purchaseCents: 90000, firstPaymentAtPurchase: false, startDate: "2026-11-20" }),
    );
    // One $300 payment Dec 20, in the second check.
    expect(simulationSentence(monthly, TODAY)?.text).toBe(
      "This would take 30% of your Dec 18 paycheck.",
    );
  });

  it("says plainly, in red, when a check would go below $0", () => {
    const sim = run(plan({ purchaseCents: 480000 }), {
      items: [existing("a", "2026-12-08", 5000)],
    });
    expect(sim.paychecks![0].after.leftCents).toBe(100000 - 5000 - 120000);
    expect(simulationSentence(sim, TODAY)).toEqual({
      text: "Your Dec 4 paycheck would be $250.00 short: Buy Now, Pay Later would take 125% of it.",
      tone: "red",
    });
  });

  it("is red when subscriptions are what take a check below $0", () => {
    const sim = run(plan({ purchaseCents: 396000 }), {
      subscriptions: [sub({ priceCents: 2000 })],
    });
    expect(sim.paychecks![0].after.leftCents).toBe(1000);
    expect(simulationSentence(sim, TODAY)).toEqual({
      text: "With $20.00 of subscriptions also due, your Dec 4 paycheck would be $10.00 short.",
      tone: "red",
    });
  });

  it("says when none of the payments fall in the next two checks", () => {
    const sim = run(
      plan({ planType: "monthly", installmentCount: 6, purchaseCents: 60000, firstPaymentAtPurchase: false, startDate: "2027-01-10" }),
    );
    expect(simulationSentence(sim, TODAY)?.text).toBe(
      "None of these payments fall in your next two paychecks; the first, $100.00, is due Feb 10, 2027.",
    );
  });

  it("says when it's all due before payday", () => {
    // A $50 pay in 30 isn't offered, but a single early payment is the same case.
    const sim = run(plan({ planType: "pay_in_30", installmentCount: 1, firstPaymentAtPurchase: false, startDate: "2026-11-02" }));
    expect(sim.beforePaydayCents).toBe(50000);
    expect(simulationSentence(sim, TODAY)?.text).toBe(
      "$500.00 would be due before your Dec 4 payday, and nothing from your next two paychecks.",
    );
  });

  it("never uses judgment words", () => {
    const sentences = [
      run(plan()),
      run(plan({ purchaseCents: 900000 })),
      run(plan({ purchaseCents: 396000 }), { subscriptions: [sub({ priceCents: 2000 })] }),
    ].map((s) => simulationSentence(s, TODAY)!.text.toLowerCase());
    for (const text of sentences) {
      expect(text).not.toMatch(/\b(bad|risky|good|safe|dangerous|careful|warning|afford)\b|!/);
    }
  });
});

describe("the check form", () => {
  it("starts on Afterpay's Pay in 4, first payment today, no price", () => {
    expect(defaultCheckValues(TODAY)).toEqual({
      provider: "afterpay",
      amount: "",
      split: "pay_in_4",
      months: "12",
      apr: "0",
      startDate: TODAY,
    });
  });

  it("a provider fills in its split, keeping the price and date", () => {
    const v: CheckFormValues = { ...defaultCheckValues(TODAY), amount: "640", startDate: "2026-12-12" };
    const affirm = withProvider(v, "affirm");
    expect(affirm).toMatchObject({ provider: "affirm", split: "monthly", months: "12", apr: "0", amount: "640", startDate: "2026-12-12" });
    expect(withProvider(affirm, "klarna")).toMatchObject({ provider: "klarna", split: "pay_in_4", amount: "640" });
  });

  it("parses into a plan by Add plan's rules", () => {
    const r = parseCheckForm({ ...defaultCheckValues(TODAY), amount: "$1,000.50" }, TODAY);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.plan).toMatchObject({
        provider: "afterpay",
        purchaseCents: 100050,
        planType: "pay_in_4",
        installmentCount: 4,
        startDate: TODAY,
        firstPaymentAtPurchase: true,
      });
    }
  });

  it("reports the errors it can show", () => {
    const base: CheckFormValues = { ...defaultCheckValues(TODAY), split: "monthly" };
    const r = parseCheckForm({ ...base, amount: "abc", months: "60", apr: "120", startDate: "" }, TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toEqual({
        amount: "Enter an amount like 129.99.",
        months: "Choose 3–48 months.",
        apr: "Enter an APR from 0 to 100.",
        startDate: "Pick the purchase date.",
      });
    }
    const p4 = parseCheckForm({ ...defaultCheckValues(TODAY), amount: "10", startDate: "" }, TODAY);
    expect(!p4.ok && p4.errors.startDate).toBe("Pick the day of the first payment.");
  });

  it("an empty APR on a monthly plan means 0%", () => {
    const r = parseCheckForm(
      { ...defaultCheckValues(TODAY), split: "monthly", amount: "300", months: "3", apr: "" },
      TODAY,
    );
    expect(r.ok && r.plan.aprPercent).toBe(0);
  });

  it("Add plan opens with the same plan, the store left to type", () => {
    const r = parseCheckForm(
      { ...defaultCheckValues(TODAY), provider: "affirm", split: "monthly", amount: "1299", months: "12", apr: "15" },
      TODAY,
    );
    if (!r.ok) throw new Error("expected a plan");
    const values = addPlanValues(r.plan);
    expect(values.merchant).toBe("");
    expect(values).toMatchObject({ provider: "affirm", amount: "1299.00", planType: "monthly", installmentCount: "12", apr: "15" });
    const saved = validatePlanForm({ ...values, merchant: "Apple" }, { id: "x", createdAt: "c" }, TODAY);
    if (!saved.ok) throw new Error("expected Add plan to accept it");
    expect(generatePayments(saved.plan).map((p) => [p.dueDate, p.amountCents])).toEqual(
      generatePayments(r.plan).map((p) => [p.dueDate, p.amountCents]),
    );
  });
});

describe("words", () => {
  it("labels the before and after row by the check's date", () => {
    expect(leftLabel("2026-12-11", "2026-12-05")).toBe("Left from Dec 11 check");
    expect(leftLabel("2027-01-08", "2026-12-05")).toBe("Left from Jan 8, 2027 check");
  });

  it("labels each week's bar by its Sunday, without the year", () => {
    expect(weekLabel("2026-11-29")).toBe("Nov 29");
    expect(weekLabel("2027-01-03")).toBe("Jan 3");
  });

  it("sums up the payments in a line", () => {
    expect(scheduleLine(run(plan()).payments, TODAY)).toBe("4 payments of $125.00, Dec 4 to Jan 15, 2027");
    expect(scheduleLine(run(plan({ purchaseCents: 10001 })).payments, TODAY)).toBe(
      "4 payments of about $25.00, Dec 4 to Jan 15, 2027",
    );
    expect(scheduleLine([], TODAY)).toBe("");
  });
});
