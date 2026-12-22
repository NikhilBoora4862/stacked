import { isISODate } from "./dates";
import type { ISODate } from "./types";

/*
 * Fixed-rate loans: the full schedule, what's left today, and what paying
 * more would change. Pure: callers pass `today`. Money is integer cents,
 * dates are YYYY-MM-DD.
 *
 * - Payment = P·r / (1 − (1+r)^−n), r = APR/12, rounded to cents.
 * - Interest is rounded to cents each month, and the last payment is
 *   whatever is left, so the balance ends at exactly $0.00.
 * - The first payment is due the month after the loan starts, on its
 *   payment day (the last day of shorter months).
 * - A payment dated before `today` counts as made; one due today is still
 *   the next payment. Stacked isn't told what was really paid, so every
 *   number here is an estimate.
 * - Adjustable rates aren't modelled: the rate is the same throughout.
 */

/** A recurring monthly extra, from a day on. 0 stops it. */
export interface MonthlyExtra {
  from: ISODate;
  cents: number;
}

/** A one-time extra payment. */
export interface LumpSum {
  date: ISODate;
  cents: number;
}

/**
 * Money paid on top of the regular payment. `monthly` is a list of changes:
 * the latest one on or before a payment's date is what's added to it, so
 * raising an extra today doesn't rewrite the payments already made.
 */
export interface Extras {
  monthly?: MonthlyExtra[];
  lumpSums?: LumpSum[];
}

export interface LoanTerms {
  principalCents: number;
  aprPercent: number;
  termMonths: number;
  startDate: ISODate;
  /** Day of the month payments are due, 1–31. The start date's when absent. */
  paymentDay?: number;
  /** Property taxes and insurance collected with each payment. */
  escrowCents?: number;
  /** Mortgage insurance collected with each payment. */
  pmiCents?: number;
}

/** One payment of a loan or a card. */
export interface DebtRow {
  number: number;
  date: ISODate;
  /** Everything due that day: principal, interest, extra, escrow and PMI. */
  paymentCents: number;
  /** What comes off the balance, extra included. */
  principalCents: number;
  interestCents: number;
  /** The part of the principal that was paid on top. */
  extraCents: number;
  /** Escrow and PMI: collected with the payment, never part of the loan. */
  escrowCents: number;
  balanceCents: number;
}

export interface DebtSchedule {
  /** What was owed before the first row. */
  startCents: number;
  rows: DebtRow[];
  totalInterestCents: number;
  /** The last payment's date; null when it's never paid off. */
  payoffDate: ISODate | null;
}

export interface LoanSchedule extends DebtSchedule {
  /** Principal and interest: the amortized payment. */
  basePaymentCents: number;
  /** The base payment with escrow and PMI: what's sent each month. */
  monthlyPaymentCents: number;
  payoffDate: ISODate;
}

export const MAX_TERM_MONTHS = 600;

export function assertCents(value: number, name: string, min = 0): void {
  if (!Number.isSafeInteger(value) || value < min) {
    throw new Error(`${name} must be an integer of at least ${min} cents, got ${value}`);
  }
}

export function assertApr(apr: number): void {
  if (!Number.isFinite(apr) || apr < 0) throw new Error(`aprPercent must be 0 or more, got ${apr}`);
}

export function assertDate(date: ISODate, name: string): void {
  if (!isISODate(date)) throw new Error(`${name} must be YYYY-MM-DD, got ${date}`);
}

/** A month's interest on `balanceCents` at APR/12, to the cent. */
export function monthInterest(balanceCents: number, aprPercent: number): number {
  return Math.round((balanceCents * aprPercent) / 1200);
}

/** Principal and interest each month, before any escrow or PMI. */
export function loanPayment(principalCents: number, aprPercent: number, termMonths: number): number {
  assertCents(principalCents, "principalCents", 1);
  assertApr(aprPercent);
  if (!Number.isInteger(termMonths) || termMonths < 1 || termMonths > MAX_TERM_MONTHS) {
    throw new Error(`termMonths must be 1 to ${MAX_TERM_MONTHS}, got ${termMonths}`);
  }
  // Rounded down at 0%, like a plan, so the payments never add up to more
  // than the loan; the last one picks up the leftover cents.
  if (aprPercent === 0) return Math.floor(principalCents / termMonths);
  const r = aprPercent / 1200;
  // −expm1(−n·log1p(r)) is 1 − (1+r)^−n without losing digits at tiny rates.
  return Math.round((principalCents * r) / -Math.expm1(-termMonths * Math.log1p(r)));
}

/** `day` of the month `n` months after `date`'s month, clamped to its last day. */
export function monthlyDate(date: ISODate, n: number, day: number): ISODate {
  const months = Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1 + n;
  const year = Math.floor(months / 12);
  const month = months % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/** The monthly extra in force on `date`. */
export function extraOn(monthly: MonthlyExtra[] | undefined, date: ISODate): number {
  let best: MonthlyExtra | undefined;
  for (const m of monthly ?? []) if (m.from <= date && (!best || m.from >= best.from)) best = m;
  return best?.cents ?? 0;
}

/**
 * Hands out lump sums as the payments go by: each counts from the first
 * payment on or after its date, after that month's interest.
 */
export function lumpSumTaker(lumpSums: LumpSum[] | undefined): (date: ISODate) => number {
  const sorted = [...(lumpSums ?? [])].sort((a, b) => (a.date < b.date ? -1 : 1));
  let i = 0;
  return (date) => {
    let cents = 0;
    for (; i < sorted.length && sorted[i].date <= date; i++) cents += sorted[i].cents;
    return cents;
  };
}

export function assertExtras(extras: Extras): void {
  for (const m of extras.monthly ?? []) {
    assertCents(m.cents, "monthly extra");
    assertDate(m.from, "monthly extra from");
  }
  for (const l of extras.lumpSums ?? []) {
    assertCents(l.cents, "lump sum");
    assertDate(l.date, "lump sum date");
  }
}

/** Every payment of a loan, with any extra payments, to a balance of $0.00. */
export function loanSchedule(terms: LoanTerms, extras: Extras = {}): LoanSchedule {
  const { principalCents, aprPercent, termMonths, startDate } = terms;
  const base = loanPayment(principalCents, aprPercent, termMonths);
  assertDate(startDate, "startDate");
  const day = terms.paymentDay ?? Number(startDate.slice(8));
  if (!Number.isInteger(day) || day < 1 || day > 31) throw new Error(`paymentDay must be 1 to 31, got ${day}`);
  const escrow = (terms.escrowCents ?? 0) + (terms.pmiCents ?? 0);
  assertCents(escrow, "escrow and PMI");
  assertExtras(extras);

  const rows: DebtRow[] = [];
  const takeLumpSums = lumpSumTaker(extras.lumpSums);
  let balance = principalCents;
  let totalInterest = 0;
  for (let n = 1; balance > 0; n++) {
    const date = monthlyDate(startDate, n, day);
    const interest = monthInterest(balance, aprPercent);
    const owed = balance + interest;
    // The last scheduled payment is whatever is left.
    const regular = n >= termMonths ? owed : Math.min(base, owed);
    const extra = Math.min(owed - regular, extraOn(extras.monthly, date) + takeLumpSums(date));
    balance = owed - regular - extra;
    totalInterest += interest;
    rows.push({
      number: n,
      date,
      paymentCents: regular + extra + escrow,
      principalCents: regular + extra - interest,
      interestCents: interest,
      extraCents: extra,
      escrowCents: escrow,
      balanceCents: balance,
    });
  }
  return {
    startCents: principalCents,
    rows,
    totalInterestCents: totalInterest,
    payoffDate: rows[rows.length - 1].date,
    basePaymentCents: base,
    monthlyPaymentCents: base + escrow,
  };
}

// ---------------------------------------------------------------------------
// As of a day
// ---------------------------------------------------------------------------

export interface DebtStanding {
  balanceCents: number;
  /** Payments dated before the day. */
  paidCount: number;
  interestPaidCents: number;
  interestLeftCents: number;
  /** The next payment, on or after the day; null once it's paid off. */
  next: DebtRow | null;
}

/**
 * Where a loan or card stands on `today`. A lump sum dated before today
 * comes off the balance straight away, even if the schedule only counts
 * it from the next payment.
 */
export function standing(schedule: DebtSchedule, today: ISODate, lumpSums: LumpSum[] = []): DebtStanding {
  assertDate(today, "today");
  const { rows } = schedule;
  let paidCount = 0;
  let interestPaid = 0;
  while (paidCount < rows.length && rows[paidCount].date < today) {
    interestPaid += rows[paidCount].interestCents;
    paidCount++;
  }
  const last = paidCount > 0 ? rows[paidCount - 1] : null;
  const pending = lumpSums
    .filter((l) => l.date < today && (!last || l.date > last.date))
    .reduce((sum, l) => sum + l.cents, 0);
  return {
    balanceCents: Math.max(0, (last ? last.balanceCents : schedule.startCents) - pending),
    paidCount,
    interestPaidCents: interestPaid,
    interestLeftCents: schedule.totalInterestCents - interestPaid,
    next: rows[paidCount] ?? null,
  };
}

// ---------------------------------------------------------------------------
// Paying more
// ---------------------------------------------------------------------------

export interface ExtraEffect {
  oldPayoffDate: ISODate | null;
  newPayoffDate: ISODate | null;
  /** Fewer payments than before; null when one of the two never ends. */
  monthsSaved: number | null;
  interestSavedCents: number | null;
}

/** What changing the extra payments does: `before` against `after`. */
export function extraEffect(before: DebtSchedule, after: DebtSchedule): ExtraEffect {
  const both = before.payoffDate !== null && after.payoffDate !== null;
  return {
    oldPayoffDate: before.payoffDate,
    newPayoffDate: after.payoffDate,
    monthsSaved: both ? before.rows.length - after.rows.length : null,
    interestSavedCents: both ? before.totalInterestCents - after.totalInterestCents : null,
  };
}

/**
 * `monthly` with the extra set to `cents` from `today` on. What was paid
 * before today stays as it was.
 */
export function withMonthlyExtra(
  monthly: MonthlyExtra[] | undefined,
  cents: number,
  today: ISODate,
): MonthlyExtra[] {
  const kept = (monthly ?? []).filter((m) => m.from < today).sort((a, b) => (a.from < b.from ? -1 : 1));
  return (kept.at(-1)?.cents ?? 0) === cents ? kept : [...kept, { from: today, cents }];
}
