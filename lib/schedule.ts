import {
  addDaysISO,
  addMonthsISO,
  compareISO,
  dayOfWeek,
  isISODate,
  lastDayOfMonthISO,
  startOfWeekISO,
} from "./dates";
import type { ISODate, Payment, PaySchedule, Plan } from "./types";

/*
 * Pure schedule engine. No I/O, no Date.now(): callers pass `today`.
 * Money is integer cents throughout; dates are YYYY-MM-DD strings.
 */

export interface Schedule {
  payments: Payment[];
  totalInterestCents: number;
}

export interface StackedWeek {
  weekStart: ISODate;
  payments: Payment[];
  totalCents: number;
}

export interface PaycheckCommitment {
  payDate: ISODate;
  /** The following payday: this check's window ends the day before. */
  nextPayDate: ISODate;
  /** Unpaid BNPL due in this check's window, plus carried-over overdue. */
  committedCents: number;
  /** Overdue payments carried onto this check (first check only). */
  overdueCents: number;
  /** Unrounded; can exceed 100. 0 when net pay is 0. */
  percentOfPay: number;
  /** Net pay minus committed. Negative when the check is over-committed. */
  remainingCents: number;
}

const PAY_IN_4_INTERVAL_DAYS = 14;
const PAY_IN_30_DAYS = 30;

// ---------------------------------------------------------------------------
// Payment generation
// ---------------------------------------------------------------------------

export function generatePayments(plan: Plan): Payment[] {
  return generateSchedule(plan).payments;
}

export function generateSchedule(plan: Plan): Schedule {
  assertValidPlan(plan);

  switch (plan.planType) {
    case "pay_in_4":
      return { payments: payIn4(plan), totalInterestCents: 0 };
    case "pay_in_30":
      return { payments: payIn30(plan), totalInterestCents: 0 };
    case "monthly":
      return monthly(plan);
  }
}

function payIn4(plan: Plan): Payment[] {
  const base = Math.floor(plan.purchaseCents / 4);
  const remainder = plan.purchaseCents - base * 4;
  const firstOffset = plan.firstPaymentAtPurchase ? 0 : 1;

  return [0, 1, 2, 3].map((i) =>
    makePayment(
      plan,
      i,
      addDaysISO(plan.startDate, (i + firstOffset) * PAY_IN_4_INTERVAL_DAYS),
      i === 0 ? base + remainder : base,
    ),
  );
}

function payIn30(plan: Plan): Payment[] {
  return [
    makePayment(
      plan,
      0,
      addDaysISO(plan.startDate, PAY_IN_30_DAYS),
      plan.purchaseCents,
    ),
  ];
}

function monthly(plan: Plan): Schedule {
  const n = plan.installmentCount;
  const principal = plan.purchaseCents;
  const apr = plan.aprPercent ?? 0;
  const amounts: number[] = [];

  if (apr === 0) {
    // Floor (not round) so earlier payments can never overshoot the total;
    // the final payment picks up the leftover cents.
    const each = Math.floor(principal / n);
    for (let i = 0; i < n - 1; i++) amounts.push(each);
    amounts.push(principal - each * (n - 1));
  } else {
    const r = apr / 100 / 12;
    const pmt = Math.round((principal * r) / (1 - Math.pow(1 + r, -n)));
    let balance = principal;
    for (let i = 0; i < n - 1; i++) {
      const interest = Math.round(balance * r);
      // Cap at what's owed so rounding on tiny balances can't go negative.
      const amount = Math.min(pmt, balance + interest);
      balance -= amount - interest;
      amounts.push(amount);
    }
    // Final payment clears whatever rounding left behind.
    amounts.push(balance + Math.round(balance * r));
  }

  // Each due date is computed from the original start (not chained) so a
  // Jan 31 plan goes Feb 28 → Mar 31, not Feb 28 → Mar 28.
  const payments = amounts.map((amount, i) =>
    makePayment(plan, i, addMonthsISO(plan.startDate, i + 1), amount),
  );

  return {
    payments,
    totalInterestCents: sumCents(payments) - principal,
  };
}

function makePayment(
  plan: Plan,
  index: number,
  dueDate: ISODate,
  amountCents: number,
): Payment {
  return {
    id: `${plan.id}-${index}`,
    planId: plan.id,
    dueDate,
    amountCents,
    status: "upcoming",
  };
}

function assertValidPlan(plan: Plan): void {
  if (!Number.isInteger(plan.purchaseCents) || plan.purchaseCents <= 0) {
    throw new Error(
      `purchaseCents must be a positive integer, got ${plan.purchaseCents}`,
    );
  }
  if (!isISODate(plan.startDate)) {
    throw new Error(`startDate must be YYYY-MM-DD, got ${plan.startDate}`);
  }
  if (!Number.isInteger(plan.installmentCount) || plan.installmentCount < 1) {
    throw new Error(
      `installmentCount must be a positive integer, got ${plan.installmentCount}`,
    );
  }
  if (plan.planType === "pay_in_4" && plan.installmentCount !== 4) {
    throw new Error("pay_in_4 plans must have installmentCount 4");
  }
  if (plan.planType === "pay_in_30" && plan.installmentCount !== 1) {
    throw new Error("pay_in_30 plans must have installmentCount 1");
  }
  const apr = plan.aprPercent;
  if (apr !== undefined && (!Number.isFinite(apr) || apr < 0)) {
    throw new Error(`aprPercent must be a non-negative number, got ${apr}`);
  }
}

// ---------------------------------------------------------------------------
// Totals and ranges
// ---------------------------------------------------------------------------

const isUnpaid = (p: Payment) => p.status !== "paid";

function sumCents(payments: Payment[]): number {
  return payments.reduce((sum, p) => sum + p.amountCents, 0);
}

function byDueDate(a: Payment, b: Payment): number {
  return compareISO(a.dueDate, b.dueDate);
}

/** Everything still owed: upcoming and missed payments, whatever their due date. */
export function totalOutstanding(payments: Payment[]): number {
  return sumCents(payments.filter(isUnpaid));
}

/** Unpaid payments whose due date is before `today`. */
export function overdueCents(payments: Payment[], today: ISODate): number {
  return sumCents(
    payments.filter((p) => isUnpaid(p) && compareISO(p.dueDate, today) < 0),
  );
}

/** Payments due between `start` and `end`, inclusive, sorted by due date. */
export function paymentsInRange(
  payments: Payment[],
  start: ISODate,
  end: ISODate,
): Payment[] {
  return payments
    .filter((p) => p.dueDate >= start && p.dueDate <= end)
    .sort(byDueDate);
}

// ---------------------------------------------------------------------------
// Stacked weeks
// ---------------------------------------------------------------------------

/** Sunday-start weeks with at least `threshold` unpaid payments due. */
export function stackedWeeks(
  payments: Payment[],
  threshold = 2,
): StackedWeek[] {
  const weeks = new Map<ISODate, Payment[]>();
  for (const p of payments.filter(isUnpaid)) {
    const key = startOfWeekISO(p.dueDate);
    const bucket = weeks.get(key);
    if (bucket) bucket.push(p);
    else weeks.set(key, [p]);
  }

  return [...weeks.entries()]
    .filter(([, group]) => group.length >= threshold)
    .sort(([a], [b]) => compareISO(a, b))
    .map(([weekStart, group]) => ({
      weekStart,
      payments: group.sort(byDueDate),
      totalCents: sumCents(group),
    }));
}

// ---------------------------------------------------------------------------
// Paychecks
// ---------------------------------------------------------------------------

/**
 * The next `count` paydays on or after `today`. `nextPayDate` is taken as-is
 * and later dates follow the schedule's frequency; a stale `nextPayDate` is
 * rolled forward.
 */
export function upcomingPayDates(
  schedule: PaySchedule,
  today: ISODate,
  count: number,
): ISODate[] {
  if (!isISODate(schedule.nextPayDate)) {
    throw new Error(
      `nextPayDate must be YYYY-MM-DD, got ${schedule.nextPayDate}`,
    );
  }
  const next = payDateSequence(schedule);
  const dates: ISODate[] = [];
  while (dates.length < count) {
    const d = next();
    if (compareISO(d, today) >= 0) dates.push(d);
  }
  return dates;
}

/**
 * Every payday from `start` through `end`, inclusive, oldest first. Unlike
 * upcomingPayDates this also reaches back before nextPayDate, so it can count
 * the checks in a calendar month that's partly in the past. From the anchor
 * on, the dates match upcomingPayDates; before it, the same pattern is run
 * backwards.
 */
export function payDatesInRange(
  schedule: PaySchedule,
  start: ISODate,
  end: ISODate,
): ISODate[] {
  if (!isISODate(schedule.nextPayDate)) {
    throw new Error(
      `nextPayDate must be YYYY-MM-DD, got ${schedule.nextPayDate}`,
    );
  }
  if (compareISO(start, end) > 0) return [];

  const before = paydaysBeforeAnchor(schedule, start);
  const after: ISODate[] = [];
  const next = payDateSequence(schedule);
  for (let d = next(); compareISO(d, end) <= 0; d = next()) {
    if (compareISO(d, start) >= 0) after.push(d);
  }
  return [...before.filter((d) => compareISO(d, end) <= 0), ...after];
}

/** Paydays before nextPayDate and on or after `start`, oldest first. */
function paydaysBeforeAnchor(schedule: PaySchedule, start: ISODate): ISODate[] {
  const anchor = schedule.nextPayDate;
  const dates: ISODate[] = [];
  const collect = (step: (k: number) => ISODate) => {
    for (let k = 1; ; k++) {
      const d = step(k);
      if (compareISO(d, start) < 0) break;
      dates.push(d);
    }
  };

  switch (schedule.frequency) {
    case "weekly":
      collect((k) => addDaysISO(anchor, -7 * k));
      break;
    case "biweekly":
      collect((k) => addDaysISO(anchor, -14 * k));
      break;
    case "monthly":
      // From the anchor each time, like payDateSequence, so the 31st clamps.
      collect((k) => addMonthsISO(anchor, -k));
      break;
    case "semimonthly": {
      // An off-pattern anchor's nominal is already the pattern date before it.
      const nominal = semimonthlyNominalFor(anchor);
      const onPattern =
        anchor === nominal || shiftWeekendToFriday(nominal) === anchor;
      let cur = onPattern ? previousSemimonthlyNominal(nominal) : nominal;
      collect(() => {
        const d = shiftWeekendToFriday(cur);
        cur = previousSemimonthlyNominal(cur);
        return d;
      });
      break;
    }
  }
  return dates.reverse();
}

/** Returns a function that yields successive paydays starting at nextPayDate. */
function payDateSequence(schedule: PaySchedule): () => ISODate {
  const anchor = schedule.nextPayDate;
  let k = 0;

  switch (schedule.frequency) {
    case "weekly":
      return () => addDaysISO(anchor, 7 * k++);
    case "biweekly":
      return () => addDaysISO(anchor, 14 * k++);
    case "monthly":
      // From the anchor each time so the 31st clamps per month without drifting.
      return () => addMonthsISO(anchor, k++);
    case "semimonthly": {
      let nominal = semimonthlyNominalFor(anchor);
      let first = true;
      return () => {
        if (first) {
          first = false;
          return anchor;
        }
        nominal = nextSemimonthlyNominal(nominal);
        return shiftWeekendToFriday(nominal);
      };
    }
  }
}

/**
 * Semimonthly paydays are the 15th and the last day of the month. Find the
 * nominal date that `iso` represents, so the sequence continues correctly
 * whether the user entered the 15th itself or the Friday it shifted to. For an
 * off-pattern date, the nominal is the last pattern date before it.
 */
function semimonthlyNominalFor(iso: ISODate): ISODate {
  const fifteenth = `${iso.slice(0, 8)}15`;
  const monthEnd = lastDayOfMonthISO(iso);
  if (iso === fifteenth || shiftWeekendToFriday(fifteenth) === iso) {
    return fifteenth;
  }
  if (iso === monthEnd || shiftWeekendToFriday(monthEnd) === iso) {
    return monthEnd;
  }
  return iso < fifteenth
    ? lastDayOfMonthISO(addMonthsISO(fifteenth, -1))
    : fifteenth;
}

function nextSemimonthlyNominal(nominal: ISODate): ISODate {
  if (nominal.endsWith("-15")) return lastDayOfMonthISO(nominal);
  return `${addDaysISO(nominal, 1).slice(0, 8)}15`;
}

function previousSemimonthlyNominal(nominal: ISODate): ISODate {
  if (nominal.endsWith("-15")) {
    return lastDayOfMonthISO(addMonthsISO(nominal, -1));
  }
  return `${nominal.slice(0, 8)}15`;
}

function shiftWeekendToFriday(iso: ISODate): ISODate {
  const dow = dayOfWeek(iso);
  if (dow === 6) return addDaysISO(iso, -1);
  if (dow === 0) return addDaysISO(iso, -2);
  return iso;
}

/**
 * For each of the next `count` paychecks, how much BNPL comes due between that
 * payday (inclusive) and the following one (exclusive). Unpaid payments due
 * before `today` (overdue, including missed) count against the first check,
 * since in practice they come out of the next paycheck.
 */
export function paycheckCommitment(
  payments: Payment[],
  paySchedule: PaySchedule,
  today: ISODate,
  count = 6,
): PaycheckCommitment[] {
  const dates = upcomingPayDates(paySchedule, today, count + 1);
  const unpaid = payments.filter(isUnpaid);
  const overdue = sumCents(
    unpaid.filter((p) => compareISO(p.dueDate, today) < 0),
  );
  const net = paySchedule.netPayCents;

  return dates.slice(0, count).map((payDate, i) => {
    const nextPayDate = dates[i + 1];
    const overdueCents = i === 0 ? overdue : 0;
    const committedCents =
      overdueCents +
      sumCents(
        unpaid.filter((p) => p.dueDate >= payDate && p.dueDate < nextPayDate),
      );
    return {
      payDate,
      nextPayDate,
      committedCents,
      overdueCents,
      percentOfPay: net > 0 ? (committedCents * 100) / net : 0,
      remainingCents: net - committedCents,
    };
  });
}

/**
 * Unpaid payments due from `today` up to (not including) the next payday.
 * They come out of money on hand now, so they don't count against any
 * upcoming check; once overdue, paycheckCommitment carries them forward.
 */
export function dueBeforeNextPayday(
  payments: Payment[],
  paySchedule: PaySchedule,
  today: ISODate,
): { payments: Payment[]; totalCents: number } {
  const [firstPayDate] = upcomingPayDates(paySchedule, today, 1);
  const due = payments
    .filter(
      (p) => isUnpaid(p) && p.dueDate >= today && p.dueDate < firstPayDate,
    )
    .sort(byDueDate);
  return { payments: due, totalCents: sumCents(due) };
}
