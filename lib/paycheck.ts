import {
  checksLeft,
  joinToPlans,
  type CheckLeft,
  type DuePayment,
  type LoansAndBills,
} from "./dashboard";
import { addDaysISO } from "./dates";
import {
  dueBeforeNextPayday,
  type PaycheckCommitment,
} from "./schedule";
import { PROVIDERS } from "./plan-form";
import type { ISODate, PaySchedule, Payment, Plan, Provider } from "./types";

/*
 * Paycheck view model. Pure: the numbers come from dueBeforeNextPayday in
 * lib/schedule.ts and checksLeft, the dashboard tile's own function, so a
 * check's "Left" is the same everywhere. The percentage and the bar are Buy
 * Now, Pay Later only.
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

export interface PaycheckRow extends CheckLeft {
  level: CommitmentLevel;
  /**
   * What's due from this check, by provider: largest first, ties in the
   * PROVIDERS order. Adds up to committedCents exactly.
   */
  byProvider: ProviderSegment[];
  /**
   * From 50% up: where half of take-home sits on the bar, as a % of the bar
   * (50, or further left once the check is over-committed and the bar is
   * scaled to what's due). Undefined under 50%.
   */
  halfPayMarkerPercent?: number;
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

/**
 * How a check's percentage reads: amber with "50% or more" from 50%, red at
 * 100% and over (the card says "Short" there), plain below 50%.
 */
export function commitmentWarning(level: CommitmentLevel): {
  tone: "amber" | "red" | null;
  note: string | null;
} {
  if (level === "over") return { tone: "red", note: null };
  if (level === "high") return { tone: "amber", note: "50% or more" };
  return { tone: null, note: null };
}

/**
 * Where half of take-home falls on a check's bar, as a % of the bar. The
 * bar is scaled to take-home, or to what's due once that's more (see
 * providerSegments), so the mark moves left as a check goes over.
 */
export function halfPayMarkerPercent(
  committedCents: number,
  netPayCents: number,
): number | undefined {
  if (netPayCents <= 0) return undefined;
  const scale = Math.max(committedCents, netPayCents);
  return (netPayCents * 50) / scale;
}

export function buildPaycheckView(
  items: { plan: Plan; payments: Payment[] }[],
  schedule: PaySchedule,
  today: ISODate,
  loans: LoansAndBills = {},
): PaycheckView {
  const all = items.flatMap((i) => i.payments);
  const join = joinToPlans(items);
  const before = dueBeforeNextPayday(all, schedule, today);

  return {
    paychecks: checksLeft(all, schedule, today, loans, PAYCHECK_COUNT).map(
      (c, i) => ({
        ...c,
        level: commitmentLevel(c.percentOfPay),
        halfPayMarkerPercent:
          commitmentLevel(c.percentOfPay) === "ok"
            ? undefined
            : halfPayMarkerPercent(c.committedCents, schedule.netPayCents),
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
