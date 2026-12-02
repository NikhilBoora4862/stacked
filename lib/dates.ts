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

/*
 * The dates the app accepts from people and backups. Anything later than
 * 2099 risks payments in year 10000, which isn't YYYY-MM-DD and can't be
 * shown; anything before 2000 is a typo.
 */
export const EARLIEST_DATE: ISODate = "2000-01-01";
export const LATEST_DATE: ISODate = "2099-12-31";

/** A real YYYY-MM-DD date from 2000 through 2099. */
export function isDateInRange(value: string): boolean {
  return isISODate(value) && value >= EARLIEST_DATE && value <= LATEST_DATE;
}

/**
 * The latest date a form accepts for a purchase or a payday: a year from
 * `today` (never past LATEST_DATE).
 */
export function latestFormDate(today: ISODate): ISODate {
  const yearAhead = addMonthsISO(today, 12);
  return yearAhead < LATEST_DATE ? yearAhead : LATEST_DATE;
}

/**
 * Why a form date can't be used, or null when it can. A date must exist,
 * be in 2000 or later, and be no more than a year from `today`.
 */
export function formDateError(
  value: string,
  today: ISODate,
  missing: string,
): string | null {
  if (!isISODate(value)) return missing;
  if (value < EARLIEST_DATE) return "Pick a date in 2000 or later.";
  if (value > latestFormDate(today)) return "Pick a date within the next year.";
  return null;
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
