import {
  assertApr,
  assertCents,
  assertDate,
  assertExtras,
  extraOn,
  lumpSumTaker,
  monthInterest,
  monthlyDate,
  type DebtRow,
  type DebtSchedule,
  type Extras,
} from "./loans";
import type { ISODate } from "./types";

/*
 * Credit cards: how long a balance takes to pay off. Pure; integer cents.
 *
 * Interest is monthly at APR/12 on the balance, with no new purchases (a
 * real card charges daily, so this is an estimate). The payment is a fixed
 * amount, or the minimum: the greater of $25 or 1% of the balance plus
 * that month's interest, never more than what's owed.
 */

export const MINIMUM_FLOOR_CENTS = 2500;
/** A payoff longer than this isn't worked out month by month: 100 years. */
export const MAX_CARD_MONTHS = 1200;

export const NEVER_PAID_OFF = "This payment never pays it off";
export const OVER_100_YEARS = "This payment takes more than 100 years to pay it off";

export type CardPayment = { kind: "fixed"; cents: number } | { kind: "minimum" };

export interface CardTerms {
  balanceCents: number;
  aprPercent: number;
  payment: CardPayment;
  /** The day the balance was as given. The first payment comes after it. */
  startDate: ISODate;
  /** Day of the month payments are due, 1–31. The start date's when absent. */
  paymentDay?: number;
}

export interface CardSchedule extends DebtSchedule {
  /**
   * "never": the payment doesn't cover the interest. "too-long": it does,
   * but it would take over 100 years. Either way payoffDate is null, and
   * the rows (and their interest) only cover the coming payments.
   */
  outcome: "paid-off" | "never" | "too-long";
  months: number | null;
  /** The first payment. The minimum gets smaller as the balance does. */
  monthlyPaymentCents: number;
}

/** The greater of $25 or 1% of the balance plus the month's interest. */
export function minimumPayment(balanceCents: number, aprPercent: number): number {
  const interest = monthInterest(balanceCents, aprPercent);
  return Math.min(
    balanceCents + interest,
    Math.max(MINIMUM_FLOOR_CENTS, Math.round(balanceCents / 100) + interest),
  );
}

/** Rows kept when a card is never paid off, for the coming payments. */
const OPEN_ENDED_ROWS = 120;
/** A balance that has grown past this stops being worked out. */
const RUNAWAY_CENTS = 1e13;

export function cardSchedule(terms: CardTerms, extras: Extras = {}): CardSchedule {
  const { balanceCents, aprPercent, payment, startDate } = terms;
  assertCents(balanceCents, "balanceCents", 1);
  assertApr(aprPercent);
  assertDate(startDate, "startDate");
  if (payment.kind === "fixed") assertCents(payment.cents, "payment");
  assertExtras(extras);
  const day = terms.paymentDay ?? Number(startDate.slice(8));
  if (!Number.isInteger(day) || day < 1 || day > 31) throw new Error(`paymentDay must be 1 to 31, got ${day}`);
  // This month's payment day if it's still ahead of the balance's date.
  const firstMonth = monthlyDate(startDate, 0, day) > startDate ? 0 : 1;
  // After this day nothing about the payment changes any more.
  const lastChange = [...(extras.monthly ?? []).map((m) => m.from), ...(extras.lumpSums ?? []).map((l) => l.date)]
    .sort()
    .at(-1);

  const rows: DebtRow[] = [];
  const takeLumpSums = lumpSumTaker(extras.lumpSums);
  let balance = balanceCents;
  let totalInterest = 0;
  let outcome: CardSchedule["outcome"] = "paid-off";
  while (balance > 0) {
    const n = rows.length;
    const date = monthlyDate(startDate, firstMonth + n, day);
    const interest = monthInterest(balance, aprPercent);
    const owed = balance + interest;
    const regular = Math.min(owed, payment.kind === "minimum" ? minimumPayment(balance, aprPercent) : payment.cents);
    const extra = Math.min(owed - regular, extraOn(extras.monthly, date) + takeLumpSums(date));
    // The balance didn't go down and nothing later would change that.
    const grows = owed - regular - extra >= balance;
    if (grows && (!lastChange || date >= lastChange || balance > RUNAWAY_CENTS)) outcome = "never";
    else if (n >= MAX_CARD_MONTHS && outcome === "paid-off") outcome = "too-long";
    if (outcome !== "paid-off" && (n >= OPEN_ENDED_ROWS || balance > RUNAWAY_CENTS)) break;
    balance = owed - regular - extra;
    totalInterest += interest;
    rows.push({
      number: n + 1,
      date,
      paymentCents: regular + extra,
      principalCents: regular + extra - interest,
      interestCents: interest,
      extraCents: extra,
      escrowCents: 0,
      balanceCents: balance,
    });
  }
  const paidOff = outcome === "paid-off";
  return {
    startCents: balanceCents,
    rows,
    totalInterestCents: totalInterest,
    payoffDate: paidOff ? rows[rows.length - 1].date : null,
    outcome,
    months: paidOff ? rows.length : null,
    monthlyPaymentCents:
      payment.kind === "minimum" ? minimumPayment(balanceCents, aprPercent) : payment.cents,
  };
}

/** What to say in place of a payoff date, or null when there is one. */
export function cardNote(schedule: CardSchedule): string | null {
  if (schedule.outcome === "never") return NEVER_PAID_OFF;
  if (schedule.outcome === "too-long") return OVER_100_YEARS;
  return null;
}
