import { addDaysISO, compareISO, startOfWeekISO } from "./dates";
import { formatCents, formatDueDate } from "./format";
import {
  overdueCents,
  paymentsInRange,
  stackedWeeks,
  totalOutstanding,
  type StackedWeek,
} from "./schedule";
import type { ISODate, Payment, Plan, Provider } from "./types";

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
}

export const DUE_SOON_DAYS = 14;
export const STACKED_WEEKS_HORIZON = 8;

/** Far enough out to mean "no end" for paymentsInRange. */
const FOREVER: ISODate = "9999-12-31";

export function buildDashboard(
  items: { plan: Plan; payments: Payment[] }[],
  today: ISODate,
): DashboardData {
  const plansById = new Map(items.map(({ plan }) => [plan.id, plan]));
  const all = items.flatMap((i) => i.payments);
  const unpaid = all.filter((p) => p.status !== "paid");

  const join = (payment: Payment): DuePayment => {
    const plan = plansById.get(payment.planId);
    if (!plan) throw new Error(`No plan for payment ${payment.id}`);
    return {
      payment,
      planId: plan.id,
      merchant: plan.merchant,
      provider: plan.provider,
    };
  };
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
  };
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
