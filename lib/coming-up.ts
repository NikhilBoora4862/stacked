import { format } from "date-fns";
import { compareISO, daysBetweenISO, startOfWeekISO, toDate } from "./dates";
import { checkLeft, type LoansAndBills } from "./dashboard";
import { formatCents, formatDueDate, paycheckName } from "./format";
import { isOverdue } from "./plan-payments";
import {
  dueBeforeNextPayday,
  paycheckCommitment,
  stackedWeeks,
} from "./schedule";
import type { ISODate, PaySchedule, Payment, Plan, Provider } from "./types";

/*
 * The dashboard's lists: "Coming up" (payments grouped by day), "Your plans"
 * (progress per plan), and the phone's "Before payday" and paycheck lines.
 * Pure; dates and money come from lib/schedule.ts.
 */

type Items = { plan: Plan; payments: Payment[] }[];

export interface ComingUpRow {
  payment: Payment;
  planId: string;
  merchant: string;
  provider: Provider;
  /** 0-based position in the plan, for setPaymentStatus. */
  index: number;
  /** 1-based installment number, and how many the plan has. */
  number: number;
  count: number;
}

export interface ComingUpGroup {
  kind: "overdue" | "day";
  /** The day, or for the overdue group its oldest due date. */
  date: ISODate;
  totalCents: number;
  /** The first shown day of a week with 2+ unpaid payments. */
  busyWeek: boolean;
  rows: ComingUpRow[];
}

/**
 * Overdue payments first (all of them), then the coming days from `from`,
 * whole days at a time, until `limit` payments are shown. The first day is
 * always shown, however many payments it has.
 */
export function comingUp(
  items: Items,
  today: ISODate,
  { limit = 4, from = today }: { limit?: number; from?: ISODate } = {},
): ComingUpGroup[] {
  const rows: ComingUpRow[] = items.flatMap(({ plan, payments }) =>
    payments.map((payment, index) => ({
      payment,
      planId: plan.id,
      merchant: plan.merchant,
      provider: plan.provider,
      index,
      number: index + 1,
      count: payments.length,
    })),
  );
  const unpaid = rows
    .filter((r) => r.payment.status !== "paid")
    .sort(
      (a, b) =>
        compareISO(a.payment.dueDate, b.payment.dueDate) ||
        a.merchant.localeCompare(b.merchant) ||
        a.number - b.number,
    );

  const groups: ComingUpGroup[] = [];
  const overdue = unpaid.filter(
    (r) => compareISO(r.payment.dueDate, today) < 0,
  );
  if (overdue.length > 0) {
    groups.push({
      kind: "overdue",
      date: overdue[0].payment.dueDate,
      totalCents: sumRows(overdue),
      busyWeek: false,
      rows: overdue,
    });
  }

  const days = new Map<ISODate, ComingUpRow[]>();
  const start = compareISO(from, today) > 0 ? from : today;
  for (const r of unpaid) {
    if (compareISO(r.payment.dueDate, start) < 0) continue;
    const day = days.get(r.payment.dueDate);
    if (day) day.push(r);
    else days.set(r.payment.dueDate, [r]);
  }

  const busy = new Set(
    stackedWeeks(unpaid.map((r) => r.payment)).map((w) => w.weekStart),
  );
  const tagged = new Set<ISODate>();
  let shown = overdue.length;
  let shownDays = 0;
  for (const [date, dayRows] of days) {
    if (shownDays > 0 || shown > 0) {
      if (shown + dayRows.length > limit) break;
    }
    const week = startOfWeekISO(date);
    const busyWeek = busy.has(week) && !tagged.has(week);
    if (busyWeek) tagged.add(week);
    groups.push({
      kind: "day",
      date,
      totalCents: sumRows(dayRows),
      busyWeek,
      rows: dayRows,
    });
    shown += dayRows.length;
    shownDays += 1;
  }
  return groups;
}

/** "Thursday, Dec 3", "Today, Dec 1", "Monday, Jan 4, 2027". */
export function dayHeading(date: ISODate, today: ISODate): string {
  const days = daysBetweenISO(today, date);
  const name =
    days === 0
      ? "Today"
      : days === 1
        ? "Tomorrow"
        : format(toDate(date), "EEEE");
  return `${name}, ${formatDueDate(date, today)}`;
}

/** "payment 2 of 4" (or "2 of 4" short); "single payment" for pay in 30. */
export function installmentLabel(
  row: { number: number; count: number },
  style: "long" | "short" = "long",
): string {
  if (row.count === 1) return "single payment";
  const n = `${row.number} of ${row.count}`;
  return style === "short" ? n : `payment ${n}`;
}

export interface PlanProgress {
  planId: string;
  merchant: string;
  provider: Provider;
  paidCount: number;
  count: number;
  /** Overdue or marked missed. */
  lateCount: number;
  leftCents: number;
}

/**
 * Plans with something left to pay, most left first; ties by store name.
 * Plans in `keep` stay even once paid off, so a plan paid off while you're
 * looking can show its paid-off moment instead of vanishing.
 */
export function planProgress(
  items: Items,
  today: ISODate,
  keep?: ReadonlySet<string>,
): PlanProgress[] {
  return items
    .map(({ plan, payments }) => {
      const unpaid = payments.filter((p) => p.status !== "paid");
      return {
        planId: plan.id,
        merchant: plan.merchant,
        provider: plan.provider,
        paidCount: payments.length - unpaid.length,
        count: payments.length,
        lateCount: unpaid.filter(
          (p) => p.status === "missed" || isOverdue(p, today),
        ).length,
        leftCents: unpaid.reduce((s, p) => s + p.amountCents, 0),
      };
    })
    .filter((p) => p.paidCount < p.count || keep?.has(p.planId))
    .sort(
      (a, b) =>
        b.leftCents - a.leftCents || a.merchant.localeCompare(b.merchant),
    );
}

/** "1 of 4 paid", or "1 of 4 paid, 1 late". */
export function progressText(p: {
  paidCount: number;
  count: number;
  lateCount: number;
}): string {
  if (p.count > 0 && p.paidCount === p.count) return "Paid off";
  const paid = `${p.paidCount} of ${p.count} paid`;
  return p.lateCount > 0 ? `${paid}, ${p.lateCount} late` : paid;
}

/**
 * The phone's "Before payday" line: what's due from today until the next
 * payday, and a sentence like "1 payment, then you're paid Friday".
 */
export function beforePayday(
  items: Items,
  schedule: PaySchedule,
  today: ISODate,
): { payDate: ISODate; count: number; totalCents: number; sentence: string } {
  const all = items.flatMap((i) => i.payments);
  const { payments, totalCents } = dueBeforeNextPayday(all, schedule, today);
  const [{ payDate }] = paycheckCommitment(all, schedule, today, 1);
  const days = daysBetweenISO(today, payDate);
  const when =
    days === 0
      ? "today"
      : days < 7
        ? format(toDate(payDate), "EEEE")
        : `on ${formatDueDate(payDate, today)}`;
  const n = payments.length;
  const sentence =
    days === 0
      ? "You're paid today"
      : n === 0
        ? `Nothing due before you're paid ${when}`
        : `${n} ${n === 1 ? "payment" : "payments"}, then you're paid ${when}`;
  return { payDate, count: n, totalCents, sentence };
}

/**
 * The phone total card's last line: "Friday's paycheck, after BNPL" and
 * "$811.52 left", or "$300.00 short" when that's more than the check. With
 * loans or bills, they come off too, as on the dashboard tile.
 */
export function paycheckAfterBnpl(
  items: Items,
  schedule: PaySchedule,
  today: ISODate,
  loans: LoansAndBills = {},
): { label: string; amount: string; short: boolean } {
  const all = items.flatMap((i) => i.payments);
  const next = checkLeft(all, schedule, today, loans);
  const name = paycheckName(next.payDate, today);
  const short = next.leftCents < 0;
  return {
    label: `${name[0].toUpperCase()}${name.slice(1)} paycheck, after ${next.after}`,
    amount: short
      ? `${formatCents(-next.leftCents)} short`
      : `${formatCents(next.leftCents)} left`,
    short,
  };
}

function sumRows(rows: ComingUpRow[]): number {
  return rows.reduce((s, r) => s + r.payment.amountCents, 0);
}

/**
 * The phone total card's "Next paycheck" view: unpaid BNPL due from today
 * until the payday after next (overdue carried in), i.e. what the next check
 * has to cover.
 */
export function nextPaycheckCents(
  items: Items,
  schedule: PaySchedule,
  today: ISODate,
): number {
  const all = items.flatMap((i) => i.payments);
  return paycheckCommitment(all, schedule, today, 1)[0].committedCents;
}
