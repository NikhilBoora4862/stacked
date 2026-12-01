import { joinToPlans, type DuePayment } from "./dashboard";
import { addDaysISO } from "./dates";
import {
  dueBeforeNextPayday,
  paycheckCommitment,
  type PaycheckCommitment,
} from "./schedule";
import type { ISODate, PaySchedule, Payment, Plan } from "./types";

/*
 * Paycheck view model. Pure: the numbers come from paycheckCommitment and
 * dueBeforeNextPayday in lib/schedule.ts.
 */

export const PAYCHECK_COUNT = 6;

/** "ok" under 50%, "high" from 50% to under 100%, "over" at 100% or more. */
export type CommitmentLevel = "ok" | "high" | "over";

export interface PaycheckRow extends PaycheckCommitment {
  level: CommitmentLevel;
  netPayCents: number;
  /** Last day this check covers: the day before the next payday. */
  windowEndDate: ISODate;
}

export interface PaycheckView {
  paychecks: PaycheckRow[];
  /** Unpaid and due from today until the first payday, soonest first. */
  dueBeforePayday: DuePayment[];
  dueBeforePaydayCents: number;
}

export function commitmentLevel(percentOfPay: number): CommitmentLevel {
  if (percentOfPay >= 100) return "over";
  if (percentOfPay >= 50) return "high";
  return "ok";
}

export function buildPaycheckView(
  items: { plan: Plan; payments: Payment[] }[],
  schedule: PaySchedule,
  today: ISODate,
): PaycheckView {
  const all = items.flatMap((i) => i.payments);
  const join = joinToPlans(items);
  const before = dueBeforeNextPayday(all, schedule, today);

  return {
    paychecks: paycheckCommitment(all, schedule, today, PAYCHECK_COUNT).map(
      (c) => ({
        ...c,
        level: commitmentLevel(c.percentOfPay),
        netPayCents: schedule.netPayCents,
        windowEndDate: addDaysISO(c.nextPayDate, -1),
      }),
    ),
    dueBeforePayday: before.payments.map(join),
    dueBeforePaydayCents: before.totalCents,
  };
}
