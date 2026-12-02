import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  format,
  getDay,
  isValid,
  lastDayOfMonth,
  parseISO,
  startOfWeek,
} from "date-fns";
import type { ISODate } from "./types";

/*
 * Calendar-date helpers. Every value in and out is a YYYY-MM-DD string.
 * Internally we parse to local midnight and format back, so arithmetic is in
 * calendar days and DST shifts can't move a date.
 */

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isISODate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const d = parseISO(value);
  // parseISO rolls "2025-02-30" into a valid-looking date; round-trip to reject it.
  return isValid(d) && format(d, "yyyy-MM-dd") === value;
}

export function toDate(iso: ISODate): Date {
  if (!isISODate(iso)) throw new Error(`Invalid ISO date: ${iso}`);
  return parseISO(iso);
}

export function toISO(date: Date): ISODate {
  return format(date, "yyyy-MM-dd");
}

export function addDaysISO(iso: ISODate, days: number): ISODate {
  return toISO(addDays(toDate(iso), days));
}

/** Adds calendar months, clamping to the last day of shorter months (Jan 31 + 1 → Feb 28/29). */
export function addMonthsISO(iso: ISODate, months: number): ISODate {
  return toISO(addMonths(toDate(iso), months));
}

/** The Sunday on or before the given date. */
export function startOfWeekISO(iso: ISODate): ISODate {
  return toISO(startOfWeek(toDate(iso), { weekStartsOn: 0 }));
}

export function lastDayOfMonthISO(iso: ISODate): ISODate {
  return toISO(lastDayOfMonth(toDate(iso)));
}

/** Calendar days from `from` to `to`: 1 for tomorrow, -1 for yesterday. */
export function daysBetweenISO(from: ISODate, to: ISODate): number {
  return differenceInCalendarDays(toDate(to), toDate(from));
}

/** 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(iso: ISODate): number {
  return getDay(toDate(iso));
}

/** ISO dates sort lexically, so plain string comparison is correct. */
export function compareISO(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
