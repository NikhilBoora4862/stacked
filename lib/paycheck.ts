import { joinToPlans, type DuePayment } from "./dashboard";
import { addDaysISO } from "./dates";
import {
  dueBeforeNextPayday,
  paycheckCommitment,
  type PaycheckCommitment,
} from "./schedule";
import { PROVIDERS } from "./plan-form";
import type { ISODate, PaySchedule, Payment, Plan, Provider } from "./types";

/*
 * Paycheck view model. Pure: the numbers come from paycheckCommitment and
 * dueBeforeNextPayday in lib/schedule.ts.
 */

export const PAYCHECK_COUNT = 6;

/** "ok" under 50%, "high" from 50% to under 100%, "over" at 100% or more. */
export type CommitmentLevel = "ok" | "high" | "over";

/** One provider's share of a check's bar. */
export interface ProviderSegment {
  provider: Provider;
  cents: number;
  /** Width in the bar, as a % of the bar (all together ≤ 100). */
  widthPercent: number;
}

export interface PaycheckRow extends PaycheckCommitment {
  level: CommitmentLevel;
  /**
   * What's due from this check, by provider: largest first, ties in the
   * PROVIDERS order. Adds up to committedCents exactly.
   */
  byProvider: ProviderSegment[];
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
      (c, i) => ({
        ...c,
        level: commitmentLevel(c.percentOfPay),
        byProvider: providerSegments(
          items,
          c,
          i === 0,
          today,
          schedule.netPayCents,
        ),
        netPayCents: schedule.netPayCents,
        windowEndDate: addDaysISO(c.nextPayDate, -1),
      }),
    ),
    dueBeforePayday: before.payments.map(join),
    dueBeforePaydayCents: before.totalCents,
  };
}

/**
 * A check's BNPL split by provider, by the same rules as paycheckCommitment:
 * unpaid payments due in the check's window, plus (first check only) unpaid
 * payments already overdue. Widths are shares of take-home pay; a check
 * that's over-committed fills the bar, split by share of what's due.
 */
export function providerSegments(
  items: { plan: Plan; payments: Payment[] }[],
  check: Pick<PaycheckCommitment, "payDate" | "nextPayDate">,
  first: boolean,
  today: ISODate,
  netPayCents: number,
): ProviderSegment[] {
  const inCheck = (p: Payment) =>
    p.status !== "paid" &&
    ((p.dueDate >= check.payDate && p.dueDate < check.nextPayDate) ||
      (first && p.dueDate < today));
  const cents = new Map<Provider, number>();
  for (const { plan, payments } of items) {
    for (const p of payments.filter(inCheck)) {
      cents.set(plan.provider, (cents.get(plan.provider) ?? 0) + p.amountCents);
    }
  }
  const total = [...cents.values()].reduce((s, c) => s + c, 0);
  // Over-committed (or no pay entered): the segments share the whole bar.
  const scale = total > netPayCents || netPayCents <= 0 ? total : netPayCents;
  return PROVIDERS.flatMap(({ value: provider }) => {
    const c = cents.get(provider) ?? 0;
    return c > 0
      ? [{ provider, cents: c, widthPercent: scale > 0 ? (c * 100) / scale : 0 }]
      : [];
  }).sort((a, b) => b.cents - a.cents);
}
