import { addDaysISO, addMonthsISO, compareISO, daysBetweenISO } from "./dates";
import type { Bill, BillCategory, BillingCycle, ISODate } from "./types";

/*
 * Bills: rent, power, insurance. One due date is stored; the rest are
 * counted from it, so a bill on the 31st comes back to the 31st after a
 * short month. Pure.
 */

export const BILL_FREQUENCIES: { value: BillingCycle; label: string }[] = [
  { value: "weekly", label: "Every week" },
  { value: "monthly", label: "Every month" },
  { value: "quarterly", label: "Every 3 months" },
  { value: "yearly", label: "Every year" },
];

export const BILL_CATEGORIES: { value: BillCategory; label: string }[] = [
  { value: "housing", label: "Housing" },
  { value: "utilities", label: "Utilities" },
  { value: "phone", label: "Phone and internet" },
  { value: "insurance", label: "Insurance" },
  { value: "transport", label: "Transport" },
  { value: "health", label: "Health" },
  { value: "education", label: "Education" },
  { value: "other", label: "Other" },
];

export function billCategoryLabel(category: BillCategory): string {
  return BILL_CATEGORIES.find((c) => c.value === category)?.label ?? "Other";
}

const PER_YEAR: Record<BillingCycle, number> = { weekly: 52, monthly: 12, quarterly: 4, yearly: 1 };
const PER: Record<BillingCycle, string> = {
  weekly: "a week",
  monthly: "a month",
  quarterly: "every 3 months",
  yearly: "a year",
};

/** "a month", "every 3 months": after an amount. */
export function perFrequency(frequency: BillingCycle): string {
  return PER[frequency];
}

/** The due date `n` cycles after the bill's stored one (before it when negative). */
function nthDate(bill: Pick<Bill, "dueDate" | "frequency">, n: number): ISODate {
  switch (bill.frequency) {
    case "weekly":
      return addDaysISO(bill.dueDate, 7 * n);
    case "monthly":
      return addMonthsISO(bill.dueDate, n);
    case "quarterly":
      return addMonthsISO(bill.dueDate, 3 * n);
    case "yearly":
      return addMonthsISO(bill.dueDate, 12 * n);
  }
}

const CYCLE_DAYS: Record<BillingCycle, number> = { weekly: 7, monthly: 31, quarterly: 92, yearly: 366 };

/** The index of the first due date on or after `day`; never before the stored one. */
function firstIndex(bill: Pick<Bill, "dueDate" | "frequency">, day: ISODate): number {
  const gap = daysBetweenISO(bill.dueDate, day);
  if (gap <= 0) return 0;
  // Never past the answer: every cycle is at most CYCLE_DAYS long.
  let n = Math.floor(gap / CYCLE_DAYS[bill.frequency]);
  while (compareISO(nthDate(bill, n), day) < 0) n++;
  return n;
}

/** Every day the bill is due from `start` through `end`. */
export function billDates(bill: Pick<Bill, "dueDate" | "frequency">, start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let n = firstIndex(bill, start); ; n++) {
    const date = nthDate(bill, n);
    if (compareISO(date, end) > 0) return out;
    out.push(date);
  }
}

/** The next due date, on or after `today`. */
export function nextBillDate(bill: Pick<Bill, "dueDate" | "frequency">, today: ISODate): ISODate {
  return nthDate(bill, firstIndex(bill, today));
}

/** What the bills come to in an average month: a twelfth of a year's. */
export function billsMonthlyCents(bills: Pick<Bill, "amountCents" | "frequency">[]): number {
  return Math.round(bills.reduce((s, b) => s + b.amountCents * PER_YEAR[b.frequency], 0) / 12);
}

/** Soonest due first, then by name. */
export function sortBills<T extends Bill>(bills: T[], today: ISODate): T[] {
  const next = new Map(bills.map((b) => [b.id, nextBillDate(b, today)]));
  return [...bills].sort(
    (a, b) => compareISO(next.get(a.id)!, next.get(b.id)!) || a.name.localeCompare(b.name),
  );
}
