import { format } from "date-fns";
import {
  addDaysISO,
  addMonthsISO,
  compareISO,
  isISODate,
  lastDayOfMonthISO,
  startOfWeekISO,
  toDate,
} from "./dates";
import {
  stackedWeekLabel,
  type DuePayment,
  type StackedWeekSummary,
} from "./dashboard";
import { dueItems, type DueItem } from "./debts";
import { isOverdue } from "./plan-payments";
import { stackedWeeks } from "./schedule";
import type { Bill, Debt, ISODate, Payment, Plan } from "./types";

/*
 * Calendar view model. Pure: builds a Sunday-start month grid and drops each
 * payment on its due date. Stacked weeks come straight from stackedWeeks() in
 * lib/schedule.ts, the same function the dashboard uses, with no horizon.
 */

/** overdue = missed, or still upcoming after its due date. */
export type CalendarTone = "upcoming" | "overdue" | "paid";

export interface CalendarPayment extends DuePayment {
  tone: CalendarTone;
  /** The installment's position in its plan (for marking it paid). */
  index: number;
}

export interface CalendarDay {
  date: ISODate;
  /** False for leading/trailing days from the neighbouring months. */
  inMonth: boolean;
  isToday: boolean;
  /** Sorted by merchant. */
  payments: CalendarPayment[];
  /** Loan payments, card payments and bills that day. */
  due: DueItem[];
  /**
   * Still to pay: the day's unpaid (upcoming or missed) plan payments, and
   * loans and bills due today or later. Those have no "paid" mark; a day
   * that's gone by is taken as paid.
   */
  unpaidCents: number;
}

export interface CalendarWeek {
  /** The row's Sunday. */
  weekStart: ISODate;
  days: CalendarDay[];
  /** Set when this week triggers a stacked-week warning. */
  stacked?: StackedWeekSummary;
}

export interface CalendarMonth {
  /** YYYY-MM */
  month: string;
  /** "December 2026" */
  label: string;
  weeks: CalendarWeek[];
}

/** First of the month containing `iso`. */
export function startOfMonthISO(iso: ISODate): ISODate {
  toDate(iso); // validate
  return `${iso.slice(0, 7)}-01`;
}

/**
 * The month to show for a `?month=YYYY-MM` URL value, as the 1st of that
 * month. Missing or malformed values fall back to `today`'s month.
 */
export function parseMonthParam(
  value: string | null | undefined,
  today: ISODate,
): ISODate {
  if (value && /^\d{4}-\d{2}$/.test(value) && isISODate(`${value}-01`)) {
    return `${value}-01`;
  }
  return startOfMonthISO(today);
}

/** "2026-12-01" → "2026-12", the `?month=` URL value. */
export function toMonthParam(anchor: ISODate): string {
  return startOfMonthISO(anchor).slice(0, 7);
}

/** The 1st of the month `delta` months from the one containing `anchor`. */
export function shiftMonth(anchor: ISODate, delta: number): ISODate {
  return addMonthsISO(startOfMonthISO(anchor), delta);
}

/** What moved the calendar to another month. */
export type MonthChange = "prev" | "next" | "jump";

/** How the month grid comes in after a month change. */
export type MonthMotion = "from-right" | "from-left" | "fade";

/** Next slides in from the right, Previous from the left; anything else
 *  (Today, a link, the back button) just fades. */
export function monthMotion(change: MonthChange | null): MonthMotion {
  if (change === "next") return "from-right";
  if (change === "prev") return "from-left";
  return "fade";
}

/** How far the grid slides, in px. */
export const MONTH_SLIDE_PX = 16;

/** Web Animations keyframes for the grid arriving. */
export function monthKeyframes(motion: MonthMotion): Keyframe[] {
  const x =
    motion === "from-right" ? MONTH_SLIDE_PX : motion === "from-left" ? -MONTH_SLIDE_PX : 0;
  return [
    { opacity: 0, transform: `translateX(${x}px)` },
    { opacity: 1, transform: "translateX(0px)" },
  ];
}

/**
 * Sunday-start rows covering the month that contains `anchor`, including the
 * leading days of the previous month and trailing days of the next. 4–6 rows.
 */
export function monthGrid(anchor: ISODate): ISODate[][] {
  const first = startOfMonthISO(anchor);
  const last = lastDayOfMonthISO(first);
  const rows: ISODate[][] = [];
  for (
    let weekStart = startOfWeekISO(first);
    compareISO(weekStart, last) <= 0;
    weekStart = addDaysISO(weekStart, 7)
  ) {
    rows.push(Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, i)));
  }
  return rows;
}

/** Payments keyed by due date; within a day, sorted by merchant. */
export function groupByDate<T extends DuePayment>(
  items: T[],
): Map<ISODate, T[]> {
  const byDate = new Map<ISODate, T[]>();
  for (const item of items) {
    const bucket = byDate.get(item.payment.dueDate);
    if (bucket) bucket.push(item);
    else byDate.set(item.payment.dueDate, [item]);
  }
  for (const bucket of byDate.values()) {
    bucket.sort((a, b) => a.merchant.localeCompare(b.merchant));
  }
  return byDate;
}

export function paymentTone(payment: Payment, today: ISODate): CalendarTone {
  if (payment.status === "paid") return "paid";
  if (payment.status === "missed" || isOverdue(payment, today))
    return "overdue";
  return "upcoming";
}

export function buildCalendarMonth(
  items: { plan: Plan; payments: Payment[] }[],
  anchor: ISODate,
  today: ISODate,
  { debts = [], bills = [] }: { debts?: Debt[]; bills?: Bill[] } = {},
): CalendarMonth {
  const first = startOfMonthISO(anchor);
  const month = first.slice(0, 7);

  // A payment an extra payment covered no longer falls due: it's left off.
  const joined: CalendarPayment[] = items.flatMap(({ plan, payments }) =>
    payments.flatMap((payment, index) =>
      payment.coveredByExtra
        ? []
        : [
            {
              payment,
              index,
              planId: plan.id,
              merchant: plan.merchant,
              provider: plan.provider,
              tone: paymentTone(payment, today),
            },
          ],
    ),
  );
  const byDate = groupByDate(joined);

  const stacked = new Map(
    stackedWeeks(items.flatMap((i) => i.payments)).map((w) => [
      w.weekStart,
      { ...w, label: stackedWeekLabel(w, today) },
    ]),
  );

  const grid = monthGrid(first);
  const dueByDate = new Map<ISODate, DueItem[]>();
  for (const d of dueItems(debts, bills, grid[0][0], grid.at(-1)![6])) {
    dueByDate.set(d.date, [...(dueByDate.get(d.date) ?? []), d]);
  }

  const weeks = grid.map((dates): CalendarWeek => {
    const weekStart = dates[0];
    const days = dates.map((date): CalendarDay => {
      const payments = byDate.get(date) ?? [];
      const due = dueByDate.get(date) ?? [];
      return {
        date,
        inMonth: date.startsWith(month),
        isToday: date === today,
        payments,
        due,
        unpaidCents:
          payments
            .filter((p) => p.tone !== "paid")
            .reduce((sum, p) => sum + p.payment.amountCents, 0) +
          (date >= today ? due.reduce((sum, d) => sum + d.amountCents, 0) : 0),
      };
    });
    const week = stacked.get(weekStart);
    return week ? { weekStart, days, stacked: week } : { weekStart, days };
  });

  return { month, label: format(toDate(first), "MMMM yyyy"), weeks };
}
