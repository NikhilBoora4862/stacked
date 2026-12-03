import { format } from "date-fns";
import { daysBetweenISO, toDate, toISO } from "./dates";
import type { ISODate } from "./types";

/* Display-only formatting. Money stays integer cents until this point. */

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function formatCents(cents: number): string {
  // `|| 0` turns negative zero (e.g. -totalCents when nothing is due) into
  // 0, which Intl would otherwise print as "-$0.00".
  return usd.format((cents || 0) / 100);
}

/**
 * An amount with a real minus sign (U+2212) when negative: "−$35.00". Pass
 * a negative number for money going out.
 */
export function formatSignedCents(cents: number): string {
  return cents < 0 ? `\u2212${formatCents(-cents)}` : formatCents(cents);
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

/**
 * The app's one rule for years in dates: show the year only when the date
 * isn't in `today`'s year ("Dec 19", but "Jan 2, 2027"). Every date
 * formatter below follows it.
 */
export function showsYear(iso: ISODate, today: ISODate): boolean {
  return iso.slice(0, 4) !== today.slice(0, 4);
}

/** "Mar 6, 2027": always with the year, for dates that stand alone. */
export function formatDateWithYear(iso: ISODate): string {
  return format(toDate(iso), "MMM d, yyyy");
}

/** "Mar 6", or "Mar 6, 2027" when not in `today`'s year. */
export function formatDueDate(iso: ISODate, today: ISODate): string {
  return showsYear(iso, today)
    ? formatDateWithYear(iso)
    : format(toDate(iso), "MMM d");
}

/**
 * A day written out, for headings: "Thursday, December 3", or
 * "Saturday, January 2, 2027" when not in `today`'s year.
 */
export function formatLongDate(iso: ISODate, today: ISODate): string {
  return format(
    toDate(iso),
    showsYear(iso, today) ? "EEEE, MMMM d, yyyy" : "EEEE, MMMM d",
  );
}

/**
 * A date range with the year shown once where possible:
 * "Dec 4 – Dec 17" (this year), "Jan 1 – Jan 14, 2027" (another year), or
 * "Dec 25, 2026 – Jan 7, 2027" when the range crosses into a new year.
 * With `alwaysYear`, the year is shown even when it's this year:
 * "Dec 4 – Dec 31, 2026".
 */
export function formatDateRange(
  start: ISODate,
  end: ISODate,
  today: ISODate,
  { alwaysYear = false }: { alwaysYear?: boolean } = {},
): string {
  const startYear = start.slice(0, 4);
  const endYear = end.slice(0, 4);
  if (startYear !== endYear) {
    return `${format(toDate(start), "MMM d, yyyy")} – ${format(toDate(end), "MMM d, yyyy")}`;
  }
  const endText = alwaysYear
    ? format(toDate(end), "MMM d, yyyy")
    : formatDueDate(end, today);
  return `${format(toDate(start), "MMM d")} – ${endText}`;
}

/** "Fri, Dec 4", or "Fri, Jan 8, 2027" when not in `today`'s year. */
export function formatPayDate(iso: ISODate, today: ISODate): string {
  return format(
    toDate(iso),
    showsYear(iso, today) ? "EEE, MMM d, yyyy" : "EEE, MMM d",
  );
}

/** Whole percent for display: "0%", "<1%", "38%", "130%". */
export function formatPercent(percent: number): string {
  if (percent > 0 && percent < 1) return "<1%";
  // Never round up to 100% when the check isn't fully committed.
  if (percent < 100 && Math.round(percent) >= 100) return "99%";
  return `${Math.round(percent)}%`;
}

/**
 * Whose paycheck, for labels like "Left from Friday's check": "today's",
 * the weekday within the next 6 days ("Friday's"), otherwise "your Dec 18".
 */
export function paycheckName(payDate: ISODate, today: ISODate): string {
  const days = daysBetweenISO(today, payDate);
  if (days === 0) return "today's";
  if (days > 0 && days < 7) return `${format(toDate(payDate), "EEEE")}'s`;
  return `your ${formatDueDate(payDate, today)}`;
}

/** "December 2026": the month and year of a date. */
export function formatMonthYear(iso: ISODate): string {
  return format(toDate(iso), "MMMM yyyy");
}

/** Today's local calendar date. The one place the UI reads the clock. */
export function todayISO(now: Date = new Date()): ISODate {
  return toISO(now);
}
