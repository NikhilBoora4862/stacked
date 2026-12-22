import { minimumPayment } from "./cards";
import { addMonthsISO, compareISO } from "./dates";
import { isLoan, summarizeDebt } from "./debts";
import { extraOn, monthInterest, monthlyDate } from "./loans";
import { providerLabel } from "./plan-form";
import type { Debt, ISODate, Payment, Plan } from "./types";

/*
 * The payoff planner: every debt, Buy Now, Pay Later plans included, paid
 * month by month with a bit extra. Pure.
 *
 * Each month every debt gets its usual payment. The extra, and whatever a
 * paid-off debt no longer needs, goes to one debt at a time: the highest
 * rate first, or the smallest balance first. Escrow and PMI aren't debt,
 * so they're left out.
 */

export type PayoffStrategy = "highest-interest" | "smallest-balance";

export const STRATEGIES: { value: PayoffStrategy; label: string; blurb: string }[] = [
  { value: "highest-interest", label: "Highest interest first", blurb: "Saves the most" },
  { value: "smallest-balance", label: "Smallest balance first", blurb: "Quick wins" },
];

export interface PlannerDebt {
  id: string;
  name: string;
  kind: "loan" | "card" | "bnpl";
  balanceCents: number;
  aprPercent: number;
  /**
   * What's normally paid in month `i` (0 is the coming month) on a balance
   * before interest. Infinity: the last payment, whatever is left.
   */
  due: (i: number, balanceCents: number) => number;
  /** What a month's payment frees up once this debt is gone. null: what was last paid. */
  freed: (i: number) => number | null;
  dateOf: (i: number) => ISODate;
}

/** A year past this many months, a debt is counted as never paid off. */
const MAX_MONTHS = 1200;
const RUNAWAY_CENTS = 1e13;

export function plannerDebt(debt: Debt, today: ISODate): PlannerDebt | null {
  const s = summarizeDebt(debt, today);
  if (s.balanceCents === 0 || !s.next) return null;
  const next = s.next;
  const dateOf = (i: number) => monthlyDate(next.date, i, debt.paymentDay);
  const base = { id: debt.id, name: debt.name, balanceCents: s.balanceCents, aprPercent: debt.aprPercent, dateOf };

  if (isLoan(debt)) {
    const rows = s.schedule.rows.slice(s.paidCount);
    // A one-time payment already made is off the balance, not due again.
    const already = next.balanceCents + next.principalCents - s.balanceCents;
    const row = (i: number) => rows[i].paymentCents - rows[i].escrowCents - (i === 0 ? already : 0);
    const last = rows.length - 1;
    const regular = s.schedule.basePaymentCents + extraOn(debt.monthlyExtras, next.date);
    return {
      ...base,
      kind: "loan",
      due: (i) => (i >= last ? Infinity : row(i)),
      freed: (i) => (i < last ? row(i) : regular),
    };
  }

  const lumps = (i: number) =>
    debt.lumpSums
      .filter((l) => l.date >= today && l.date <= dateOf(i) && (i === 0 || l.date > dateOf(i - 1)))
      .reduce((sum, l) => sum + l.cents, 0);
  const { payment } = debt;
  const extra = (i: number) => extraOn(debt.monthlyExtras, dateOf(i));
  return {
    ...base,
    kind: "card",
    due: (i, balance) =>
      (payment.kind === "fixed" ? payment.cents : minimumPayment(balance, debt.aprPercent)) + extra(i) + lumps(i),
    freed: (i) => (payment.kind === "fixed" ? payment.cents + extra(i) : null),
  };
}

/** A plan with something left to pay. Overdue payments are due in the first month. */
export function plannerPlan({ plan, payments }: { plan: Plan; payments: Payment[] }, today: ISODate): PlannerDebt | null {
  const unpaid = payments
    .filter((p) => p.status !== "paid" && p.amountCents > 0)
    .sort((a, b) => compareISO(a.dueDate, b.dueDate));
  if (unpaid.length === 0) return null;
  const months: { cents: number; date: ISODate }[] = [];
  let m = 0;
  for (const p of unpaid) {
    while (addMonthsISO(today, m + 1) <= p.dueDate) m++;
    while (months.length <= m) months.push({ cents: 0, date: addMonthsISO(today, months.length) });
    months[m] = { cents: months[m].cents + p.amountCents, date: p.dueDate < today ? today : p.dueDate };
  }
  const apr = plan.planType === "monthly" ? (plan.aprPercent ?? 0) : 0;
  const r = apr / 1200;
  // With interest, what's owed today is less than the payments add up to.
  const balance = Math.round(months.reduce((sum, x, i) => sum + x.cents / (1 + r) ** (i + 1), 0));
  const last = months.length - 1;
  return {
    id: `plan-${plan.id}`,
    name: `${plan.merchant}, ${providerLabel(plan.provider)}`,
    kind: "bnpl",
    balanceCents: balance,
    aprPercent: apr,
    due: (i) => (i >= last ? Infinity : months[i].cents),
    // Freed only in the months it would have been due.
    freed: (i) => months[i]?.cents ?? 0,
    dateOf: (i) => months[i]?.date ?? addMonthsISO(today, i),
  };
}

export function plannerDebts(
  debts: Debt[],
  plans: { plan: Plan; payments: Payment[] }[],
  today: ISODate,
): PlannerDebt[] {
  return [...debts.map((d) => plannerDebt(d, today)), ...plans.map((p) => plannerPlan(p, today))].filter(
    (d): d is PlannerDebt => d !== null,
  );
}

export interface PayoffStep {
  id: string;
  name: string;
  /** The month it's paid off, as a date. */
  date: ISODate;
}

export interface PayoffPlan {
  /** Each debt in the order it's paid off. */
  order: PayoffStep[];
  /** null when something is never paid off at these payments. */
  debtFreeDate: ISODate | null;
  /** Interest from today on. Not meaningful when debtFreeDate is null. */
  interestCents: number;
}

const FIRST: Record<PayoffStrategy, (a: Open, b: Open) => number> = {
  "highest-interest": (a, b) => b.debt.aprPercent - a.debt.aprPercent || a.balance - b.balance,
  "smallest-balance": (a, b) => a.balance - b.balance || b.debt.aprPercent - a.debt.aprPercent,
};

type Open = { debt: PlannerDebt; balance: number; lastPaid: number };

/**
 * Pays everything off. `strategy` null is the plan as it is: usual
 * payments only, and nothing moves from one debt to another.
 */
export function payoffPlan(debts: PlannerDebt[], extraCents: number, strategy: PayoffStrategy | null): PayoffPlan {
  const all: Open[] = debts.map((debt) => ({ debt, balance: debt.balanceCents, lastPaid: 0 }));
  const order: PayoffStep[] = [];
  let interest = 0;

  for (let i = 0; i < MAX_MONTHS && order.length < all.length; i++) {
    let pool = strategy ? extraCents : 0;
    const closed: Open[] = [];
    const settle = (o: Open) => {
      if (o.balance === 0) closed.push(o);
    };
    for (const o of all) {
      const freed = o.debt.freed(i) ?? o.lastPaid;
      if (o.balance === 0) {
        pool += freed;
        continue;
      }
      const due = o.debt.due(i, o.balance);
      const cost = monthInterest(o.balance, o.debt.aprPercent);
      interest += cost;
      const pay = Math.min(o.balance + cost, due);
      o.balance += cost - pay;
      pool += Math.max(0, (Number.isFinite(due) ? due : freed) - pay);
      o.lastPaid = Number.isFinite(due) ? due : freed;
      settle(o);
    }
    if (strategy) {
      // The next in line gets what's left over, then the one after it.
      while (pool > 0) {
        const [target] = all.filter((o) => o.balance > 0).sort(FIRST[strategy]);
        if (!target) break;
        const pay = Math.min(pool, target.balance);
        target.balance -= pay;
        pool -= pay;
        settle(target);
      }
    }
    order.push(
      ...closed
        .map((o) => ({ id: o.debt.id, name: o.debt.name, date: o.debt.dateOf(i) }))
        .sort((a, b) => compareISO(a.date, b.date)),
    );
    if (all.some((o) => o.balance > RUNAWAY_CENTS)) break;
  }

  const done = order.length === all.length;
  const last = order.reduce<ISODate | null>((max, s) => (max && max >= s.date ? max : s.date), null);
  return { order, debtFreeDate: done ? last : null, interestCents: interest };
}

export interface PayoffComparison {
  /** The usual payments, nothing extra, nothing moved. */
  asIs: PayoffPlan;
  plans: Record<PayoffStrategy, PayoffPlan>;
  /**
   * How much less interest highest-interest-first pays, between the two
   * totals to the dollar, as they're shown; null when either never ends.
   */
  savedByInterestFirstCents: number | null;
}

const toDollar = (cents: number) => Math.round(cents / 100) * 100;

export function comparePayoff(debts: PlannerDebt[], extraCents: number): PayoffComparison {
  const plans = {
    "highest-interest": payoffPlan(debts, extraCents, "highest-interest"),
    "smallest-balance": payoffPlan(debts, extraCents, "smallest-balance"),
  };
  const [a, b] = [plans["highest-interest"], plans["smallest-balance"]];
  return {
    asIs: payoffPlan(debts, 0, null),
    plans,
    savedByInterestFirstCents: a.debtFreeDate && b.debtFreeDate ? toDollar(b.interestCents) - toDollar(a.interestCents) : null,
  };
}
