import { format } from "date-fns";
import {
  addDaysISO,
  compareISO,
  lastDayOfMonthISO,
  startOfWeekISO,
  toDate,
} from "./dates";
import {
  formatCents,
  formatDueDate,
  formatPercent,
  paycheckName,
} from "./format";
import { dueFromCheck, dueTotal } from "./debts";
import { PROVIDERS } from "./plan-form";
import {
  overdueCents,
  payDatesInRange,
  paycheckCommitment,
  paymentsInRange,
  stackedWeeks,
  totalOutstanding,
  type PaycheckCommitment,
  type StackedWeek,
} from "./schedule";
import type { Bill, Debt, ISODate, PaySchedule, Payment, Plan, Provider } from "./types";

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

// ---------------------------------------------------------------------------
// Stat tiles
// ---------------------------------------------------------------------------

export type StatTileKey = "total" | "month" | "overdue" | "left";

export interface StatTile {
  key: StatTileKey;
  /** "Total owed", "Due in December", "Overdue", "Left from Friday's check". */
  label: string;
  /** The big number; null when there's nothing to show (no pay schedule). */
  cents: number | null;
  /** "danger" for money overdue or a check that's overspent. */
  tone: "default" | "danger";
  /** The line under the number: "Across 5 active plans", "Nike, since Nov 25". */
  context: string;
}

export interface LoansAndBills {
  debts?: Debt[];
  bills?: Bill[];
}

export interface CheckLeft extends PaycheckCommitment {
  /** Loans and bills due from this check. */
  loansDueCents: number;
  /** Its pay less Buy Now, Pay Later, loans and bills. Negative when short. */
  leftCents: number;
}

/**
 * What each of the next `count` checks leaves: its pay less Buy Now, Pay
 * Later, and less the loans and bills due from it. The dashboard's tile, the
 * phone's paycheck line and the Paycheck page all read this.
 */
export function checksLeft(
  payments: Payment[],
  schedule: PaySchedule,
  today: ISODate,
  loans: LoansAndBills = {},
  count = 1,
): CheckLeft[] {
  return paycheckCommitment(payments, schedule, today, count).map((c) => {
    const loansDueCents = dueTotal(dueFromCheck(loans, c));
    return { ...c, loansDueCents, leftCents: c.remainingCents - loansDueCents };
  });
}

/** Whether there's any loan, card or bill to take off a check. */
export function hasLoansOrBills({ debts = [], bills = [] }: LoansAndBills): boolean {
  return debts.length + bills.length > 0;
}

/** The next check, and what `leftCents` comes after, in words. */
export function checkLeft(
  payments: Payment[],
  schedule: PaySchedule,
  today: ISODate,
  loans: LoansAndBills = {},
): CheckLeft & { after: string } {
  return {
    ...checksLeft(payments, schedule, today, loans)[0],
    after: hasLoansOrBills(loans) ? "BNPL, loans and bills" : "BNPL",
  };
}

/**
 * The four dashboard tiles. Pure: totals come from lib/schedule.ts, and the
 * "Left from" tile is the first check from paycheckCommitment, less the
 * loans and bills due from it when there are any (checkLeft).
 */
export function buildStatTiles(
  items: { plan: Plan; payments: Payment[] }[],
  today: ISODate,
  schedule?: PaySchedule | null,
  loans: LoansAndBills = {},
): StatTile[] {
  const all = items.flatMap((i) => i.payments);
  const unpaid = all.filter((p) => p.status !== "paid");
  const join = joinToPlans(items);

  // Total owed.
  const totalCents = totalOutstanding(all);
  const active = items.filter((i) =>
    i.payments.some((p) => p.status !== "paid"),
  ).length;

  // Due this month: everything unpaid through the month's last day, which
  // takes in anything overdue from earlier months too.
  const monthStart = `${today.slice(0, 7)}-01`;
  const monthEnd = lastDayOfMonthISO(today);
  const dueThisMonth = unpaid.filter((p) => compareISO(p.dueDate, monthEnd) <= 0);
  const monthCents = sumOf(dueThisMonth);
  const monthPayCents = schedule
    ? payDatesInRange(schedule, monthStart, monthEnd).length *
      schedule.netPayCents
    : 0;

  // Overdue: unpaid and due before today, oldest first.
  const overdue = unpaid
    .filter((p) => compareISO(p.dueDate, today) < 0)
    .map(join)
    .sort(byDateThenMerchant);

  const tiles: StatTile[] = [
    {
      key: "total",
      label: "Total owed",
      cents: totalCents,
      tone: "default",
      context:
        totalCents === 0
          ? "You're all paid off"
          : `Across ${active} active ${active === 1 ? "plan" : "plans"}`,
    },
    {
      key: "month",
      label: `Due in ${format(toDate(today), "MMMM")}`,
      cents: monthCents,
      tone: "default",
      context:
        dueThisMonth.length === 0
          ? "Nothing due this month"
          : `${countLabel(dueThisMonth.length)}${
              monthPayCents > 0
                ? `, ${formatPercent((monthCents * 100) / monthPayCents)} of your pay`
                : ""
            }`,
    },
    {
      key: "overdue",
      label: "Overdue",
      cents: sumOf(overdue.map((o) => o.payment)),
      tone: overdue.length > 0 ? "danger" : "default",
      context: overdueContext(overdue, today),
    },
  ];

  if (!schedule) {
    tiles.push({
      key: "left",
      label: "Left from next paycheck",
      cents: null,
      tone: "default",
      context: "Add your pay schedule",
    });
  } else {
    const next = checkLeft(all, schedule, today, loans);
    tiles.push({
      key: "left",
      label: `Left from ${paycheckName(next.payDate, today)} check`,
      cents: next.leftCents,
      tone: next.leftCents < 0 ? "danger" : "default",
      context: `of ${formatCents(schedule.netPayCents)} after ${next.after}`,
    });
  }
  return tiles;
}

/** "Nike, since Nov 25", "Nike and Zara, since …", "3 payments, since …". */
function overdueContext(overdue: DuePayment[], today: ISODate): string {
  if (overdue.length === 0) return "Nothing overdue";
  const since = `since ${formatDueDate(overdue[0].payment.dueDate, today)}`;
  const stores = [...new Set(overdue.map((o) => o.merchant))];
  if (overdue.length === 1) return `${stores[0]}, ${since}`;
  if (stores.length === 1) return `${stores[0]}, ${overdue.length} payments ${since}`;
  if (stores.length === 2) return `${stores[0]} and ${stores[1]}, ${since}`;
  return `${overdue.length} payments, ${since}`;
}

function countLabel(n: number): string {
  return `${n} ${n === 1 ? "payment" : "payments"}`;
}

function sumOf(payments: Payment[]): number {
  return payments.reduce((sum, p) => sum + p.amountCents, 0);
}
