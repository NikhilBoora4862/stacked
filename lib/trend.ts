import { differenceInCalendarMonths, format, startOfMonth } from "date-fns";
import { addDaysISO, addMonthsISO, daysBetweenISO, startOfWeekISO, toDate, toISO } from "./dates";
import { formatCents, formatDueDate, formatMonthYear } from "./format";
import { upcomingRenewals } from "./subscriptions";
import type { ISODate, Payment, Subscription } from "./types";

/*
 * The small trend charts on the dashboard and Subscriptions: what's due each
 * week, and what subscriptions charge each month. Pure: the series, the
 * line's geometry and its peak. Money stays integer cents.
 */

export interface TrendPoint {
  /** First day of the week or month. */
  start: ISODate;
  cents: number;
}

/**
 * Buy Now, Pay Later due each Sunday-start week (the stacked-weeks
 * convention), for `weeks` weeks from the one holding `today`. Counts every
 * payment not yet paid (upcoming or missed) due in the week.
 */
export function weeklyDue(payments: Payment[], today: ISODate, weeks = 8): TrendPoint[] {
  const first = startOfWeekISO(today);
  const out: TrendPoint[] = Array.from({ length: weeks }, (_, i) => ({
    start: addDaysISO(first, 7 * i),
    cents: 0,
  }));
  const end = addDaysISO(first, 7 * weeks);
  for (const p of payments) {
    if (p.status === "paid" || p.dueDate < first || p.dueDate >= end) continue;
    out[Math.floor(daysBetweenISO(first, p.dueDate) / 7)].cents += p.amountCents;
  }
  return out;
}

/**
 * What subscriptions will charge in each calendar month, for `months`
 * months from the one holding `today` (this month counts from today on).
 * Trials count from the day they turn into paid ones; paused and cancelled
 * subscriptions count nothing.
 */
export function monthlyCharges(subs: Subscription[], today: ISODate, months = 12): TrendPoint[] {
  const first = toISO(startOfMonth(toDate(today)));
  const out: TrendPoint[] = Array.from({ length: months }, (_, i) => ({
    start: addMonthsISO(first, i),
    cents: 0,
  }));
  const end = addMonthsISO(first, months);
  const days = daysBetweenISO(today, end) - 1;
  for (const r of upcomingRenewals(subs, today, days)) {
    const i = differenceInCalendarMonths(toDate(r.date), toDate(first));
    if (i >= 0 && i < months) out[i].cents += r.amountCents;
  }
  return out;
}

/** The sum of a series. */
export function seriesTotal(points: TrendPoint[]): number {
  return points.reduce((sum, p) => sum + p.cents, 0);
}

/** The first highest point, or -1 when every point is zero (nothing to mark). */
export function peakIndex(points: TrendPoint[]): number {
  let best = -1;
  for (let i = 0; i < points.length; i++) {
    if (points[i].cents > 0 && (best < 0 || points[i].cents > points[best].cents)) best = i;
  }
  return best;
}

export interface LineGeometry {
  /** SVG path data in a `width` × `height` box. */
  d: string;
  /** Each point, in the same box. */
  points: { x: number; y: number }[];
}

/**
 * The line through `values`, evenly spaced across `width`, scaled so zero
 * sits on the bottom edge (less `pad`) and the highest value `pad` below the
 * top. All zeros (or one point) draw flat along the bottom.
 */
export function lineGeometry(values: number[], width: number, height: number, pad = 6): LineGeometry {
  const max = Math.max(0, ...values);
  const span = height - 2 * pad;
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  const round = (n: number) => Math.round(n * 100) / 100;
  const points = values.map((v, i) => ({
    x: round(values.length > 1 ? i * step : width / 2),
    y: round(height - pad - (max > 0 ? (Math.max(0, v) / max) * span : 0)),
  }));
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
  return { d, points };
}

/**
 * A short key for a series: changes whenever any value does, so the chart
 * knows the data changed (and draws its line again).
 */
export function seriesKey(points: TrendPoint[]): string {
  return points.map((p) => `${p.start}:${p.cents}`).join(",");
}

export type TrendUnit = "week" | "month";

/** Where a point falls, in words: "week of Dec 13" or "March 2027". */
export function pointName(point: TrendPoint, unit: TrendUnit, today: ISODate): string {
  return unit === "week" ? `week of ${formatDueDate(point.start, today)}` : formatMonthYear(point.start);
}

/** The peak in a line, "Highest: $154.49, March 2027", or null when it's all zero. */
export function describePeak(points: TrendPoint[], unit: TrendUnit, today: ISODate): string | null {
  const i = peakIndex(points);
  if (i < 0) return null;
  return `Highest: ${formatCents(points[i].cents)}, ${pointName(points[i], unit, today)}`;
}

/**
 * What the chart says, for a screen reader: the span, then each nonzero
 * point, then the peak. "Nothing due" when it's all zero.
 */
export function trendDescription(points: TrendPoint[], unit: TrendUnit, today: ISODate): string {
  if (points.length === 0) return "No data.";
  const from = unit === "week" ? formatDueDate(points[0].start, today) : formatMonthYear(points[0].start);
  const span = `${points.length} ${unit}s from ${from}`;
  const nonzero = points.filter((p) => p.cents > 0);
  if (nonzero.length === 0) return `${span}: nothing due.`;
  const each = nonzero.map((p) => `${pointName(p, unit, today)}, ${formatCents(p.cents)}`).join("; ");
  return `${span}. ${each}. ${describePeak(points, unit, today)}.`;
}

/** The labels under the line's two ends: "This week" … "Jan 17", or "This month" … "Nov 2027". */
export function trendEnds(points: TrendPoint[], unit: TrendUnit, today: ISODate): [string, string] {
  if (points.length === 0) return ["", ""];
  const last = points[points.length - 1].start;
  return unit === "week"
    ? ["This week", `Week of ${formatDueDate(last, today)}`]
    : ["This month", format(toDate(last), "MMM yyyy")];
}
