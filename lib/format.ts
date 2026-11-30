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

/** "Mar 6", or "Mar 6, 2027" when not in `today`'s year. */
export function formatDueDate(iso: ISODate, today: ISODate): string {
  const sameYear = iso.slice(0, 4) === today.slice(0, 4);
  return format(toDate(iso), sameYear ? "MMM d" : "MMM d, yyyy");
}

/** Today's local calendar date. The one place the UI reads the clock. */
export function todayISO(now: Date = new Date()): ISODate {
  return toISO(now);
}
