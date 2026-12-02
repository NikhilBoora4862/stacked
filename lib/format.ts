import { format } from "date-fns";
import { toDate, toISO } from "./dates";
import type { ISODate } from "./types";

/* Display-only formatting. Money stays integer cents until this point. */

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function formatCents(cents: number): string {
  return usd.format(cents / 100);
}

/**
 * Short amount for narrow calendar cells: "$63", "$1.2k". Display-only and
 * rounded; anywhere precision matters, use formatCents.
 */
export function formatCentsCompact(cents: number): string {
  if (cents > 0 && cents < 100) return "<$1";
  const dollars = Math.round(cents / 100);
  if (dollars < 1000) return `$${dollars}`;
  const thousands = Math.round(dollars / 100) / 10;
  return `$${thousands.toLocaleString("en-US")}k`;
}

/** "Mar 6", or "Mar 6, 2027" when not in `today`'s year. */
export function formatDueDate(iso: ISODate, today: ISODate): string {
  const sameYear = iso.slice(0, 4) === today.slice(0, 4);
  return format(toDate(iso), sameYear ? "MMM d" : "MMM d, yyyy");
}

/**
 * A date range with the year shown once where possible:
 * "Dec 4 – Dec 17" (this year), "Jan 1 – Jan 14, 2027" (another year), or
 * "Dec 25, 2026 – Jan 7, 2027" when the range crosses into a new year.
 */
export function formatDateRange(
  start: ISODate,
  end: ISODate,
  today: ISODate,
): string {
  const startYear = start.slice(0, 4);
  const endYear = end.slice(0, 4);
  if (startYear !== endYear) {
    return `${format(toDate(start), "MMM d, yyyy")} – ${format(toDate(end), "MMM d, yyyy")}`;
  }
  return `${format(toDate(start), "MMM d")} – ${formatDueDate(end, today)}`;
}

/** "Fri, Dec 4", or "Fri, Jan 8, 2027" when not in `today`'s year. */
export function formatPayDate(iso: ISODate, today: ISODate): string {
  const sameYear = iso.slice(0, 4) === today.slice(0, 4);
  return format(toDate(iso), sameYear ? "EEE, MMM d" : "EEE, MMM d, yyyy");
}

/** Whole percent for display: "0%", "<1%", "38%", "130%". */
export function formatPercent(percent: number): string {
  if (percent > 0 && percent < 1) return "<1%";
  // Never round up to 100% when the check isn't fully committed.
  if (percent < 100 && Math.round(percent) >= 100) return "99%";
  return `${Math.round(percent)}%`;
}

/** "December 2026": the month and year of a date. */
export function formatMonthYear(iso: ISODate): string {
  return format(toDate(iso), "MMMM yyyy");
}

/** Today's local calendar date. The one place the UI reads the clock. */
export function todayISO(now: Date = new Date()): ISODate {
  return toISO(now);
}
