import { format } from "date-fns";
import { addDaysISO, daysBetweenISO, startOfWeekISO, toDate } from "./dates";
import { dueBySource, dueFromCheck, dueTotal, type DueSource } from "./debts";
import { formatCents, formatDueDate, formatPercent } from "./format";
import {
  applyProviderPreset,
  MONTHLY_MAX_INSTALLMENTS,
  MONTHLY_MIN_INSTALLMENTS,
  validatePlanForm,
  type PlanFormErrors,
  type PlanFormValues,
} from "./plan-form";
import { generateSchedule, paycheckCommitment } from "./schedule";
import { upcomingRenewals } from "./subscriptions";
import type {
  Bill,
  Debt,
  ISODate,
  PaySchedule,
  Payment,
  Plan,
  Provider,
  Subscription,
} from "./types";

/*
 * "Can I afford it?" (/check): what a plan you haven't taken yet would do to
 * your next paychecks. Pure, and built on the same rules as the dashboard:
 * a check's Buy Now, Pay Later is paycheckCommitment's, and its loans and
 * bills are dueFromCheck's, so the "before" numbers are exactly the ones the
 * dashboard's tile and paycheck chart show.
 * Nothing here is saved.
 */

/** The id the hypothetical plan's payments carry. Never stored. */
export const PREVIEW_PLAN_ID = "check-preview";

/** How many paychecks and weeks the check looks at. */
export const SIM_PAYCHECKS = 2;
export const SIM_WEEKS = 6;

/** The plan shapes the check offers: Pay in 4 every 2 weeks, or monthly. */
export type CheckSplit = "pay_in_4" | "monthly";

/** The /check form, as typed. Every field stays editable. */
export interface CheckFormValues {
  provider: Provider;
  /** Dollars as typed, e.g. "500" or "129.99". */
  amount: string;
  split: CheckSplit;
  /** Monthly only, as typed. */
  months: string;
  /** Monthly only, percent as typed. */
  apr: string;
  /**
   * Pay in 4: the first payment, made at checkout (the purchase date).
   * Monthly: the purchase date; the first payment is a month later.
   */
  startDate: ISODate;
}

export type CheckFormErrors = Partial<
  Record<"amount" | "months" | "apr" | "startDate", string>
>;

/** A fresh form: Afterpay's split, first payment today. */
export function defaultCheckValues(today: ISODate): CheckFormValues {
  return withProvider(
    {
      provider: "afterpay",
      amount: "",
      split: "pay_in_4",
      months: "12",
      apr: "0",
      startDate: today,
    },
    "afterpay",
  );
}

/**
 * Picking a provider fills in its usual split (the same presets as Add
 * plan): Pay in 4 for most, 12 months at 0% for Affirm. The amount and the
 * date are kept; the split stays editable after.
 */
export function withProvider(
  values: CheckFormValues,
  provider: Provider,
): CheckFormValues {
  const preset = applyProviderPreset(toPlanFormValues(values), provider);
  const split: CheckSplit = preset.planType === "monthly" ? "monthly" : "pay_in_4";
  return {
    ...values,
    provider,
    split,
    months: split === "monthly" ? preset.installmentCount : values.months,
    apr: split === "monthly" ? preset.apr || "0" : values.apr,
  };
}

function toPlanFormValues(values: CheckFormValues): PlanFormValues {
  return {
    provider: values.provider,
    // The check has no store; Add plan asks for it.
    merchant: "This purchase",
    amount: values.amount,
    planType: values.split,
    startDate: values.startDate,
    installmentCount: values.split === "monthly" ? values.months : "4",
    apr: values.split === "monthly" ? values.apr : "",
    // Pay in 4 here always starts at checkout: the date is the first payment.
    firstPaymentAtPurchase: values.split === "pay_in_4",
    notes: "",
  };
}

export type CheckFormResult =
  | { ok: true; plan: Plan }
  | { ok: false; errors: CheckFormErrors };

/**
 * The form as a Plan, by Add plan's rules (lib/plan-form.ts), so the check
 * accepts exactly what Add plan would save.
 */
export function parseCheckForm(
  values: CheckFormValues,
  today: ISODate,
): CheckFormResult {
  const result = validatePlanForm(
    toPlanFormValues(values),
    { id: PREVIEW_PLAN_ID, createdAt: `${today}T12:00:00.000Z` },
    today,
  );
  if (result.ok) return result;
  const e: PlanFormErrors = result.errors;
  const errors: CheckFormErrors = {};
  if (e.amount) errors.amount = e.amount;
  if (e.installmentCount) {
    errors.months = `Choose ${MONTHLY_MIN_INSTALLMENTS}–${MONTHLY_MAX_INSTALLMENTS} months.`;
  }
  if (e.apr) errors.apr = e.apr;
  if (e.startDate) {
    errors.startDate =
      e.startDate === "Pick a purchase date."
        ? values.split === "pay_in_4"
          ? "Pick the day of the first payment."
          : "Pick the purchase date."
        : e.startDate;
  }
  return { ok: false, errors };
}

/**
 * What Add plan is prefilled with after "Add this plan": the check's plan,
 * with the store left for the user to type.
 */
export function addPlanValues(plan: Plan): PlanFormValues {
  return {
    provider: plan.provider,
    merchant: "",
    amount: centsToInput(plan.purchaseCents),
    planType: plan.planType,
    startDate: plan.startDate,
    installmentCount: String(plan.installmentCount),
    apr: plan.planType === "monthly" ? String(plan.aprPercent ?? 0) : "",
    firstPaymentAtPurchase: plan.firstPaymentAtPurchase,
    notes: "",
  };
}

function centsToInput(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// The simulation
// ---------------------------------------------------------------------------

/** One side of a paycheck: before or after the new plan. */
export interface CheckSide {
  /** Buy Now, Pay Later due from this check (overdue included on the first). */
  bnplCents: number;
  /** Take-home minus BNPL, loans and bills. Negative when they're more than the check. */
  leftCents: number;
  /** BNPL as a share of take-home; 0 with no pay. Unrounded. */
  percentOfPay: number;
}

export interface SimPaycheck {
  payDate: ISODate;
  /** The following payday: this check covers up to the day before. */
  nextPayDate: ISODate;
  netPayCents: number;
  before: CheckSide;
  after: CheckSide;
  /** The new plan's payments due in this check's window. */
  addedCents: number;
  /** The new plan's share of take-home pay. Unrounded. */
  addedPercentOfPay: number;
  /** Loans and bills due in this check's window, and what they are. */
  loansCents: number;
  loans: DueSource[];
  /** Subscription charges in this check's window. */
  subscriptionCents: number;
  /** What's left after BNPL (with the new plan), loans, bills and subscriptions. */
  leftAfterSubscriptionsCents: number;
}

export interface SimWeek {
  /** The Sunday it starts. */
  weekStart: ISODate;
  /** Unpaid BNPL already due that week. */
  beforeCents: number;
  /** The new plan's payments that week. */
  addedCents: number;
  afterCents: number;
}

export interface Simulation {
  /** The hypothetical plan; null before the form is filled in. */
  plan: Plan | null;
  /** Its payments: what Add plan would schedule. */
  payments: Payment[];
  totalInterestCents: number;
  /** The new plan's payments due before the first payday (from money on hand). */
  beforePaydayCents: number;
  /** The next two checks; null with no pay schedule. */
  paychecks: SimPaycheck[] | null;
  /** Week by week, Sunday-start, from this week: always SIM_WEEKS. */
  weeks: SimWeek[];
}

const sum = (payments: Payment[]) =>
  payments.reduce((s, p) => s + p.amountCents, 0);

/**
 * What the plan in `plan` would add, against the plans you have (`items`,
 * statuses merged), your loans and bills, your subscriptions and your pay
 * schedule. With `plan`
 * null (nothing entered yet) "after" is the same as "before".
 */
export function simulatePlan({
  items,
  subscriptions,
  debts = [],
  bills = [],
  schedule,
  plan,
  today,
}: {
  items: { plan: Plan; payments: Payment[] }[];
  subscriptions: Subscription[];
  debts?: Debt[];
  bills?: Bill[];
  schedule: PaySchedule | null;
  plan: Plan | null;
  today: ISODate;
}): Simulation {
  const hypothetical: Plan | null = plan && { ...plan, id: PREVIEW_PLAN_ID };
  const { payments, totalInterestCents } = hypothetical
    ? generateSchedule(hypothetical)
    : { payments: [], totalInterestCents: 0 };
  const existing = items.flatMap((i) => i.payments);
  const unpaid = existing.filter((p) => p.status !== "paid");

  let paychecks: SimPaycheck[] | null = null;
  let beforePaydayCents = 0;
  if (schedule) {
    const before = paycheckCommitment(existing, schedule, today, SIM_PAYCHECKS);
    const after = paycheckCommitment(
      [...existing, ...payments],
      schedule,
      today,
      SIM_PAYCHECKS,
    );
    const net = schedule.netPayCents;
    const side = (committed: number, loansCents: number): CheckSide => ({
      bnplCents: committed,
      leftCents: net - committed - loansCents,
      percentOfPay: net > 0 ? (committed * 100) / net : 0,
    });
    paychecks = before.map((b, i) => {
      const a = after[i];
      const addedCents = a.committedCents - b.committedCents;
      const due = dueFromCheck({ debts, bills }, b);
      const loansCents = dueTotal(due);
      const subscriptionCents = upcomingRenewals(
        subscriptions,
        b.payDate,
        // Through the day before the next payday.
        Math.max(0, daysBetweenISO(b.payDate, b.nextPayDate) - 1),
      ).reduce((s, r) => s + r.amountCents, 0);
      return {
        payDate: b.payDate,
        nextPayDate: b.nextPayDate,
        netPayCents: net,
        before: side(b.committedCents, loansCents),
        after: side(a.committedCents, loansCents),
        addedCents,
        addedPercentOfPay: net > 0 ? (addedCents * 100) / net : 0,
        loansCents,
        loans: dueBySource(due),
        subscriptionCents,
        leftAfterSubscriptionsCents: net - a.committedCents - loansCents - subscriptionCents,
      };
    });
    const firstPayday = before[0].payDate;
    beforePaydayCents = sum(
      payments.filter((p) => p.dueDate >= today && p.dueDate < firstPayday),
    );
  }

  const firstWeek = startOfWeekISO(today);
  const weeks: SimWeek[] = Array.from({ length: SIM_WEEKS }, (_, i) => {
    const weekStart = addDaysISO(firstWeek, 7 * i);
    const weekEnd = addDaysISO(weekStart, 6);
    const inWeek = (p: Payment) => p.dueDate >= weekStart && p.dueDate <= weekEnd;
    const beforeCents = sum(unpaid.filter(inWeek));
    const addedCents = sum(payments.filter(inWeek));
    return { weekStart, beforeCents, addedCents, afterCents: beforeCents + addedCents };
  });

  return {
    plan: hypothetical,
    payments,
    totalInterestCents,
    beforePaydayCents,
    paychecks,
    weeks,
  };
}

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

/** "Dec 6": a week's short label under its bar (the hidden table has the year). */
export function weekLabel(weekStart: ISODate): string {
  return format(toDate(weekStart), "MMM d");
}

/**
 * What the checks leave together, before and with the plan: the chart's
 * "Left for everything else". A check that comes up short leaves nothing;
 * it doesn't take from the other one.
 */
export function leftForEverythingElse(paychecks: SimPaycheck[]): {
  beforeCents: number;
  afterCents: number;
} {
  const total = (side: "before" | "after") =>
    paychecks.reduce((s, c) => s + Math.max(0, c[side].leftCents), 0);
  return { beforeCents: total("before"), afterCents: total("after") };
}

/** "Loans and bills counted: Honda Civic $195.91, Electric $68.00." Null with none. */
export function loansCountedLine(check: Pick<SimPaycheck, "loans" | "loansCents">): string | null {
  if (check.loans.length === 0) return null;
  const list = check.loans.map((l) => `${l.name} ${formatCents(l.cents)}`).join(", ");
  return `Loans and bills counted, ${formatCents(check.loansCents)}: ${list}`;
}

/** "Left from Dec 11 check": the before and after row's label. */
export function leftLabel(payDate: ISODate, today: ISODate): string {
  return `Left from ${formatDueDate(payDate, today)} check`;
}

/**
 * One plain sentence of facts about the plan, with its tone: "red" when a
 * paycheck would go below $0, otherwise "default". Never a judgment.
 * Null with no pay schedule (the page shows its empty state instead).
 */
export function simulationSentence(
  sim: Simulation,
  today: ISODate,
): { text: string; tone: "default" | "red" } | null {
  if (!sim.paychecks || !sim.plan) return null;
  const date = (c: SimPaycheck) => formatDueDate(c.payDate, today);

  // Below $0 comes first, and in red: BNPL, loans and bills, then with
  // subscriptions.
  const short = sim.paychecks.find((c) => c.after.leftCents < 0);
  if (short) {
    return {
      text: `Your ${date(short)} paycheck would be ${formatCents(-short.after.leftCents)} short: Buy Now, Pay Later would take ${formatPercent(short.after.percentOfPay)} of it${
        short.loansCents > 0 ? `, and ${formatCents(short.loansCents)} of loans and bills is also due` : ""
      }.`,
      tone: "red",
    };
  }
  const shortWithSubs = sim.paychecks.find((c) => c.leftAfterSubscriptionsCents < 0);
  if (shortWithSubs) {
    return {
      text: `With ${formatCents(shortWithSubs.subscriptionCents)} of subscriptions also due, your ${date(shortWithSubs)} paycheck would be ${formatCents(-shortWithSubs.leftAfterSubscriptionsCents)} short.`,
      tone: "red",
    };
  }

  const hit = sim.paychecks.filter((c) => c.addedCents > 0);
  if (hit.length === 0) {
    const first = sim.payments[0];
    const lastCheck = sim.paychecks[sim.paychecks.length - 1];
    const firstAfter = sim.payments.find((p) => p.dueDate >= lastCheck.nextPayDate);
    if (sim.beforePaydayCents > 0) {
      return {
        text: `${formatCents(sim.beforePaydayCents)} would be due before your ${date(sim.paychecks[0])} payday, and nothing from your next two paychecks.`,
        tone: "default",
      };
    }
    return {
      text: `None of these payments fall in your next two paychecks; the first, ${formatCents((firstAfter ?? first).amountCents)}, is due ${formatDueDate((firstAfter ?? first).dueDate, today)}.`,
      tone: "default",
    };
  }
  const top = Math.max(...hit.map((c) => c.addedPercentOfPay));
  const largest = hit.filter(
    (c) => formatPercent(c.addedPercentOfPay) === formatPercent(top),
  );
  const which =
    largest.length > 1
      ? `${largest.map(date).join(" and ")} paychecks`
      : `${date(largest[0])} paycheck`;
  return {
    text: `This would take ${formatPercent(top)} of your ${which}.`,
    tone: "default",
  };
}

/**
 * The plan's payments in a line: "4 payments of $125.00, Dec 5 to Jan 16",
 * or "12 payments of about $117.25, Jan 5 to Dec 5, 2027" when rounding or
 * interest makes one of them differ.
 */
export function scheduleLine(payments: Payment[], today: ISODate): string {
  const count = payments.length;
  if (count === 0) return "";
  const counts = new Map<number, number>();
  for (const p of payments) counts.set(p.amountCents, (counts.get(p.amountCents) ?? 0) + 1);
  const [typical] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const amount =
    counts.size === 1 ? formatCents(typical) : `about ${formatCents(typical)}`;
  const span =
    count === 1
      ? formatDueDate(payments[0].dueDate, today)
      : `${formatDueDate(payments[0].dueDate, today)} to ${formatDueDate(payments[count - 1].dueDate, today)}`;
  return `${count} ${count === 1 ? "payment" : "payments"} of ${amount}, ${span}`;
}
