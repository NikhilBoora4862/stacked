import { addDaysISO, compareISO, startOfWeekISO } from "./dates";
import { formatCents, formatDueDate } from "./format";
import { PROVIDERS } from "./plan-form";
import {
  overdueCents,
  paycheckCommitment,
  paymentsInRange,
  stackedWeeks,
  totalOutstanding,
  type PaycheckCommitment,
  type StackedWeek,
} from "./schedule";
import type { ISODate, PaySchedule, Payment, Plan, Provider } from "./types";

/*
 * Dashboard view model. Pure: every number comes from lib/schedule.ts; this
 * file only joins payments to their plan and slices them relative to `today`.
 */

export interface DuePayment {
  payment: Payment;
  planId: string;
  merchant: string;
  provider: Provider;
}

export interface StackedWeekSummary extends StackedWeek {
  /** "Week of Dec 13: 3 payments, $112.50" */
  label: string;
}

export interface ProviderOwed {
  provider: Provider;
  cents: number;
  /** Unrounded share of everything owed, 0–100. Display-only. */
  percent: number;
}

export interface DashboardData {
  totalOwedCents: number;
  overdueCents: number;
  /** Unpaid (upcoming or missed) and due before today, oldest first. */
  overdue: DuePayment[];
  /** Unpaid and due from today through today + 13 days, soonest first. */
  dueSoon: DuePayment[];
  /** Earliest unpaid payment due today or later. */
  nextPayment?: DuePayment;
  /** Plans with at least one unpaid payment. */
  activePlanCount: number;
  /** Stacked weeks from this week through the next HORIZON - 1 weeks. */
  stackedWeeks: StackedWeekSummary[];
  /** The next paycheck's commitment, when a pay schedule is set. */
  nextPaycheck?: PaycheckCommitment;
}

export const DUE_SOON_DAYS = 14;
export const STACKED_WEEKS_HORIZON = 8;

/** Far enough out to mean "no end" for paymentsInRange. */
const FOREVER: ISODate = "9999-12-31";

/** Returns a function that attaches each payment's plan details. */
export function joinToPlans(
  items: { plan: Plan; payments: Payment[] }[],
): (payment: Payment) => DuePayment {
  const plansById = new Map(items.map(({ plan }) => [plan.id, plan]));
  return (payment) => {
    const plan = plansById.get(payment.planId);
    if (!plan) throw new Error(`No plan for payment ${payment.id}`);
    return {
      payment,
      planId: plan.id,
      merchant: plan.merchant,
      provider: plan.provider,
    };
  };
}

export function buildDashboard(
  items: { plan: Plan; payments: Payment[] }[],
  today: ISODate,
  paySchedule?: PaySchedule | null,
): DashboardData {
  const all = items.flatMap((i) => i.payments);
  const unpaid = all.filter((p) => p.status !== "paid");
  const join = joinToPlans(items);
  const joinSorted = (payments: Payment[]) =>
    payments.map(join).sort(byDateThenMerchant);

  const overdue = joinSorted(
    unpaid.filter((p) => compareISO(p.dueDate, today) < 0),
  );
  const dueSoon = joinSorted(
    paymentsInRange(unpaid, today, addDaysISO(today, DUE_SOON_DAYS - 1)),
  );
  const upcoming = joinSorted(paymentsInRange(unpaid, today, FOREVER));

  const thisWeek = startOfWeekISO(today);
  const lastWeek = addDaysISO(thisWeek, 7 * (STACKED_WEEKS_HORIZON - 1));

  return {
    totalOwedCents: totalOutstanding(all),
    overdueCents: overdueCents(all, today),
    overdue,
    dueSoon,
    nextPayment: upcoming[0],
    activePlanCount: items.filter((i) =>
      i.payments.some((p) => p.status !== "paid"),
    ).length,
    stackedWeeks: stackedWeeks(all)
      .filter((w) => w.weekStart >= thisWeek && w.weekStart <= lastWeek)
      .map((w) => ({ ...w, label: stackedWeekLabel(w, today) })),
    nextPaycheck: paySchedule
      ? paycheckCommitment(all, paySchedule, today, 1)[0]
      : undefined,
  };
}

/**
 * How many payments are overdue: unpaid (upcoming or missed) and due before
 * `today`. Drives the red badge on Plans and the dot on the phone bell.
 */
export function overdueCount(
  items: { payments: Payment[] }[],
  today: ISODate,
): number {
  return items
    .flatMap((i) => i.payments)
    .filter((p) => p.status !== "paid" && compareISO(p.dueDate, today) < 0)
    .length;
}

/**
 * Everything still owed (upcoming and missed), split by provider. Largest
 * first; ties keep the PROVIDERS order. Empty when nothing is owed.
 */
export function owedByProvider(
  items: { plan: Plan; payments: Payment[] }[],
): ProviderOwed[] {
  const total = totalOutstanding(items.flatMap((i) => i.payments));
  if (total === 0) return [];
  return PROVIDERS.map(({ value: provider }) => {
    const cents = totalOutstanding(
      items
        .filter((i) => i.plan.provider === provider)
        .flatMap((i) => i.payments),
    );
    return { provider, cents, percent: (cents / total) * 100 };
  })
    .filter((p) => p.cents > 0)
    .sort((a, b) => b.cents - a.cents);
}

export function stackedWeekLabel(week: StackedWeek, today: ISODate): string {
  const n = week.payments.length;
  return `Week of ${formatDueDate(week.weekStart, today)}: ${n} ${
    n === 1 ? "payment" : "payments"
  }, ${formatCents(week.totalCents)}`;
}

function byDateThenMerchant(a: DuePayment, b: DuePayment): number {
  return (
    compareISO(a.payment.dueDate, b.payment.dueDate) ||
    a.merchant.localeCompare(b.merchant)
  );
}
