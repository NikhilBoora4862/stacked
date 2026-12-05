import { formatDueDate } from "./format";
import { providerLabel } from "./plan-form";
import { generatePayments } from "./schedule";
import { applyExtras } from "./extra-payment";
import type {
  ExtraPayment,
  ISODate,
  Payment,
  PaymentStatusOverride,
  Plan,
} from "./types";

/*
 * Merges stored statuses into freshly generated payments. Pure: the stored
 * data is only plans + overrides, so the schedule can never drift.
 */

/** Payments with status/paidAt merged in by installment index. */
export function applyStatuses(
  payments: Payment[],
  overrides: PaymentStatusOverride[],
): Payment[] {
  const byIndex = new Map(overrides.map((o) => [o.index, o]));
  return payments.map((payment, index) => {
    const override = byIndex.get(index);
    if (!override) return payment;
    const merged: Payment = { ...payment, status: override.status };
    if (override.status === "paid" && override.paidAt) {
      merged.paidAt = override.paidAt;
    }
    return merged;
  });
}

/**
 * A plan's payments: generated from the plan, statuses merged in, then any
 * extra payments taken off (see lib/extra-payment.ts).
 */
export function paymentsForPlan(
  plan: Plan,
  overrides: PaymentStatusOverride[],
  extras: ExtraPayment[] = [],
): Payment[] {
  return applyExtras(
    applyStatuses(
      generatePayments(plan),
      overrides.filter((o) => o.planId === plan.id),
    ),
    extras.filter((e) => e.planId === plan.id),
  );
}

/** What a payment was scheduled at, before any extra payments. */
export const scheduledAmount = (p: Payment) => p.scheduledCents ?? p.amountCents;

export interface EditImpact {
  /** Keep stored statuses (matched by index) after saving. */
  keepStatuses: boolean;
  /** Ask the user before saving, because statuses would be lost. */
  needsConfirm: boolean;
  /** How many stored statuses would be cleared. */
  clearedCount: number;
}

/**
 * Same installment count → statuses (and extra payments) stay, matched by
 * index (even if the amount, dates, or plan type changed). Different count
 * → both are cleared, and the user must confirm if there were any.
 * `overrideCount` counts stored statuses and extra payments together.
 */
export function editImpact(
  oldPlan: Plan,
  newPlan: Plan,
  overrideCount: number,
): EditImpact {
  if (oldPlan.installmentCount === newPlan.installmentCount) {
    return { keepStatuses: true, needsConfirm: false, clearedCount: 0 };
  }
  return {
    keepStatuses: false,
    needsConfirm: overrideCount > 0,
    clearedCount: overrideCount,
  };
}

/** Summary numbers for a plan card. */
export interface PlanSummary {
  paidCount: number;
  totalCount: number;
  remainingCents: number;
  totalCents: number;
  nextPayment?: Payment;
}

export function summarizePlan(payments: Payment[]): PlanSummary {
  const unpaid = payments.filter((p) => p.status !== "paid");
  return {
    paidCount: payments.length - unpaid.length,
    totalCount: payments.length,
    remainingCents: unpaid.reduce((s, p) => s + p.amountCents, 0),
    // The whole plan as scheduled (extra payments don't change it).
    totalCents: payments.reduce((s, p) => s + scheduledAmount(p), 0),
    // Generated payments are already in date order.
    nextPayment: unpaid[0],
  };
}

/**
 * "Last payment Dec 19": when the plan's final payment is due, for the plan
 * card's hover line. Undefined for a plan with no payments.
 */
export function lastPaymentLine(payments: Payment[], today: ISODate): string | undefined {
  const last = payments.at(-1);
  return last && `Last payment ${formatDueDate(last.dueDate, today)}`;
}

/** A plan with every payment paid: what it cost, and how many were late. */
export interface Payoff {
  totalCents: number;
  count: number;
  /** Paid after their due date. */
  lateCount: number;
}

/** null until every payment is paid. */
export function payoff(payments: Payment[]): Payoff | null {
  if (payments.length === 0 || payments.some((p) => p.status !== "paid")) {
    return null;
  }
  return {
    totalCents: payments.reduce((s, p) => s + scheduledAmount(p), 0),
    count: payments.length,
    lateCount: payments.filter((p) => p.paidAt && p.paidAt > p.dueDate).length,
  };
}

/** "All on time", "1 payment late", "2 of 4 payments late". */
export function payoffTimeliness(p: Payoff): string {
  if (p.lateCount === 0) return p.count === 1 ? "Paid on time" : "All on time";
  if (p.count === 1) return "Paid late";
  if (p.lateCount === 1) return "1 payment late";
  return `${p.lateCount} of ${p.count} payments late`;
}

/** Derived, never stored: an upcoming payment whose due date has passed. */
export function isOverdue(payment: Payment, today: string): boolean {
  return payment.status === "upcoming" && payment.dueDate < today;
}

/** True when any payment is overdue or marked missed. */
export function needsAttention(payments: Payment[], today: string): boolean {
  return payments.some((p) => isOverdue(p, today) || p.status === "missed");
}

/**
 * Order for the plans list: plans that need attention first, then by the
 * next unpaid due date (soonest first), with paid-off plans last. Ties keep
 * the incoming order (newest first). Returns a new array.
 */
export function sortPlansForList<T extends { payments: Payment[] }>(
  items: T[],
  today: string,
): T[] {
  const rank = (item: T) => {
    const next = item.payments.find((p) => p.status !== "paid");
    if (!next) return { group: 2, date: "" };
    return { group: needsAttention(item.payments, today) ? 0 : 1, date: next.dueDate };
  };
  return items
    .map((item, i) => ({ item, i, r: rank(item) }))
    .sort(
      (a, b) =>
        a.r.group - b.r.group ||
        (a.r.date < b.r.date ? -1 : a.r.date > b.r.date ? 1 : 0) ||
        a.i - b.i,
    )
    .map(({ item }) => item);
}

/**
 * Plans whose store or provider matches every word of `query`, ignoring case
 * and accents ("klarna", "nike after", "cafe" for "Café"). An empty query
 * matches everything. Keeps the incoming order.
 */
export function filterPlans<T extends { plan: Plan }>(
  items: T[],
  query: string,
): T[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return items;
  return items.filter(({ plan }) => {
    const text = fold(`${plan.merchant} ${providerLabel(plan.provider)}`);
    return words.every((w) => text.includes(w));
  });
}

/** Lower case, without accents. */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** The plans list's tabs. */
export type PlanTab = "upcoming" | "paid" | "overdue";

export const PLAN_TABS: { value: PlanTab; label: string }[] = [
  { value: "upcoming", label: "Upcoming" },
  { value: "paid", label: "Paid" },
  { value: "overdue", label: "Overdue" },
];

/** `?show=` → a tab; anything else is Upcoming. */
export function parsePlanTab(param: string | null): PlanTab {
  return param === "paid" || param === "overdue" ? param : "upcoming";
}

/**
 * Upcoming: plans with payments still to make (overdue ones included, so
 * nothing owed is hidden by default). Paid: paid off. Overdue: plans with a
 * payment past due or marked missed.
 */
export function inPlanTab(
  payments: Payment[],
  tab: PlanTab,
  today: string,
): boolean {
  const done = payments.every((p) => p.status === "paid");
  if (tab === "paid") return done;
  if (tab === "overdue") return needsAttention(payments, today);
  return !done;
}

export function planTabCounts(
  items: { payments: Payment[] }[],
  today: string,
): Record<PlanTab, number> {
  const count = (tab: PlanTab) =>
    items.filter((i) => inPlanTab(i.payments, tab, today)).length;
  return { upcoming: count("upcoming"), paid: count("paid"), overdue: count("overdue") };
}

/** How far into a staggered reveal row `i` starts: at most 8 steps (0–7). */
export function staggerStep(i: number, max = 8): number {
  return Math.min(Math.max(i, 0), max - 1);
}
