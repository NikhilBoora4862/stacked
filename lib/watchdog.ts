import { addDaysISO, addMonthsISO, compareISO, daysBetweenISO } from "./dates";
import { formatCents, formatDueDate } from "./format";
import { findLoanPayments, isKnownDebt, lenderPayment, type LoanPayments } from "./lenders";
import { bnplCharge, feeKind, FEE_LABELS, merchantKey, sameMerchant, type BnplProvider, type FeeKind } from "./merchants";
import { applyProviderPreset, centsToDollarInput, defaultFormValues, providerLabel, type PlanFormValues } from "./plan-form";
import type { StatementTransaction } from "./statement";
import { defaultSubscriptionValues, type SubscriptionFormValues } from "./subscription-form";
import type { BillingCycle, Debt, ISODate, Payment, Plan, Subscription, SubscriptionCategory } from "./types";

/*
 * Money Watchdog: what a statement says that the user may want to know.
 * Pure functions over imported transactions (lib/statement.ts), the
 * user's subscriptions and plans, and what they've dismissed. Integer
 * cents and YYYY-MM-DD dates throughout.
 *
 * Six kinds of finding, in the order the report shows them:
 *   1. Subscriptions you aren't tracking: a recurring charge that doesn't
 *      match any subscription in Stacked.
 *   2. Price went up: a recurring charge whose latest price is higher.
 *   3. Trials that turned into charges: $1.00 or less, then full price.
 *   4. Worth a look: duplicates, an unusually large amount, a small charge
 *      from a merchant seen only once, and bank fees.
 *   5. Buy Now, Pay Later payments, matched to a plan's installment or not.
 *   6. Loan and card payments, by lender, not on the Loans page yet. Their
 *      rows are left out of everything above.
 *
 * The words are facts: what was charged, when, how often. Never a
 * judgment (tested against a list of words that aren't allowed).
 */

// ---------------------------------------------------------------------------
// Cadence
// ---------------------------------------------------------------------------

export type Cadence = "weekly" | "biweekly" | "monthly" | "quarterly" | "yearly";
export type Confidence = "high" | "medium" | "low";

interface CadenceRule {
  /** Days for weekly and every 2 weeks; months for the rest. */
  step: number;
  unit: "days" | "months";
  /** How far a charge may land from where it's expected, in days. */
  tolerance: number;
  /** Within this many days is "tight" (high confidence). */
  tight: number;
  perYear: number;
  /** Fewest charges to call it recurring. */
  minCharges: number;
}

export const CADENCES: Record<Cadence, CadenceRule> = {
  weekly: { step: 7, unit: "days", tolerance: 2, tight: 1, perYear: 52, minCharges: 3 },
  biweekly: { step: 14, unit: "days", tolerance: 2, tight: 1, perYear: 26, minCharges: 3 },
  monthly: { step: 1, unit: "months", tolerance: 4, tight: 2, perYear: 12, minCharges: 3 },
  quarterly: { step: 3, unit: "months", tolerance: 7, tight: 3, perYear: 4, minCharges: 3 },
  yearly: { step: 12, unit: "months", tolerance: 10, tight: 5, perYear: 1, minCharges: 2 },
};

const CADENCE_ORDER: readonly Cadence[] = ["weekly", "biweekly", "monthly", "quarterly", "yearly"];

/** "every week", "every 2 weeks", "every month", "every 3 months", "every year". */
export function cadencePhrase(c: Cadence): string {
  return { weekly: "every week", biweekly: "every 2 weeks", monthly: "every month", quarterly: "every 3 months", yearly: "every year" }[c];
}

/** "a week", "every 2 weeks", "a month"...: after a price. */
export function perCadence(c: Cadence): string {
  return { weekly: "a week", biweekly: "every 2 weeks", monthly: "a month", quarterly: "every 3 months", yearly: "a year" }[c];
}

/** The charge after `date`, `n` steps on. */
export function stepFrom(date: ISODate, c: Cadence, n = 1): ISODate {
  const r = CADENCES[c];
  return r.unit === "days" ? addDaysISO(date, r.step * n) : addMonthsISO(date, r.step * n);
}

/** A charge's average cost a month: a twelfth of what it costs a year. */
export function monthlyEquivalent(cents: number, c: Cadence): number {
  return Math.round((cents * CADENCES[c].perYear) / 12);
}

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

export interface WatchdogPlan {
  plan: Plan;
  payments: Payment[];
}

export interface WatchdogInput {
  transactions: StatementTransaction[];
  subscriptions: Subscription[];
  plans: WatchdogPlan[];
  /** Loans and cards already in Stacked. */
  debts?: Debt[];
  /** Ids of findings the user said are normal. */
  dismissed: Iterable<string>;
  today: ISODate;
}

/** One charge, as findings refer to it. */
export interface Charge {
  id: string;
  date: ISODate;
  amountCents: number;
}

const asCharge = (t: StatementTransaction): Charge => ({ id: t.id, date: t.date, amountCents: t.amountCents });

// ---------------------------------------------------------------------------
// Recurring charges
// ---------------------------------------------------------------------------

export interface RecurringCharge {
  merchant: string;
  merchantKey: string;
  cadence: Cadence;
  /** Oldest first. */
  charges: Charge[];
  latestCents: number;
  latestDate: ISODate;
  nextExpected: ISODate;
  confidence: Confidence;
  /** Still charging: the next charge isn't overdue by the statements' last day. */
  active: boolean;
}

/** Amounts within 10% of each other: the same price, give or take tax or currency. */
export function withinTenPercent(a: number, b: number): boolean {
  return Math.abs(a - b) * 10 <= Math.max(a, b);
}

/**
 * A price step: higher, and by no more than half. Allowed once in a series,
 * so a subscription that went from $15.49 to $17.99 is still one series.
 */
function isStepUp(from: number, to: number): boolean {
  return to > from && to * 2 <= from * 3;
}

/**
 * Days since 1970-01-01 for a YYYY-MM-DD date: plain arithmetic in UTC, so
 * the hot loops below never touch a time zone or a Date per comparison.
 */
const dayCache = new Map<string, number>();
export function dayNumber(iso: ISODate): number {
  let n = dayCache.get(iso);
  if (n === undefined) {
    n = Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000;
    if (dayCache.size > 50_000) dayCache.clear();
    dayCache.set(iso, n);
  }
  return n;
}

const stepCache = new Map<string, number>();
/** dayNumber(stepFrom(date, c, n)), remembered: the walk asks for the same few thousand often. */
function stepDay(date: ISODate, c: Cadence, n = 1): number {
  const key = `${date}|${c}|${n}`;
  let v = stepCache.get(key);
  if (v === undefined) {
    v = dayNumber(stepFrom(date, c, n));
    if (stepCache.size > 100_000) stepCache.clear();
    stepCache.set(key, v);
  }
  return v;
}

/** Whether `date` is where the next charge after `prev` (the k-th after `first`) should land. */
function onCadence(c: Cadence, first: ISODate, k: number, prev: ISODate, date: ISODate): number | null {
  const tol = CADENCES[c].tolerance;
  const d = dayNumber(date);
  const fromPrev = Math.abs(d - stepDay(prev, c));
  // From the first charge too, so a monthly charge on the 31st that lands
  // on the 28th in February comes back to the 31st.
  const fromFirst = Math.abs(d - stepDay(first, c, k));
  const off = Math.min(fromPrev, fromFirst);
  return off <= tol ? off : null;
}

interface Run {
  cadence: Cadence;
  items: StatementTransaction[];
  offsets: number[];
}

/** The first index at or after `from` whose day is `day` or later. */
function firstAtOrAfter(days: number[], day: number, from: number): number {
  let lo = from;
  let hi = days.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (days[mid] < day) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** The longest chain from `start` at cadence `c`, each next charge the closest in price. */
function walk(sorted: StatementTransaction[], days: number[], used: Set<string>, startIndex: number, c: Cadence): Run {
  const start = sorted[startIndex];
  const items = [start];
  const offsets: number[] = [];
  let stepped = false;
  let i = startIndex;
  for (;;) {
    const prev = items.at(-1)!;
    const tol = CADENCES[c].tolerance;
    // The window opens a little before the expected day: two days early
    // for a week, about a month on for a month. Charges are sorted by day,
    // so jump to the window's start instead of reading every one between.
    const lo = stepDay(prev.date, c) - tol - (CADENCES[c].unit === "months" ? 3 : 0);
    const hi = lo + 2 * tol + (CADENCES[c].unit === "months" ? 6 : 0);
    let best: { j: number; off: number; step: boolean; diff: number } | null = null;
    for (let j = firstAtOrAfter(days, lo, i + 1); j < sorted.length; j++) {
      const t = sorted[j];
      if (days[j] > hi) break;
      if (used.has(t.id)) continue;
      // The price first: a cheap check that turns most candidates away.
      const same = withinTenPercent(prev.amountCents, t.amountCents);
      const step = !same && !stepped && isStepUp(prev.amountCents, t.amountCents);
      if (!same && !step) continue;
      const off = onCadence(c, start.date, items.length, prev.date, t.date);
      if (off === null) continue;
      const diff = Math.abs(t.amountCents - prev.amountCents);
      // Prefer the same price over a step, then the closest price, then the closest day.
      if (
        !best ||
        (best.step && !step) ||
        (best.step === step && (diff < best.diff || (diff === best.diff && off < best.off)))
      ) {
        best = { j, off, step, diff };
      }
    }
    if (!best) break;
    items.push(sorted[best.j]);
    offsets.push(best.off);
    if (best.step) stepped = true;
    i = best.j;
  }
  return { cadence: c, items, offsets };
}

function confidenceOf(run: Run): Confidence {
  const rule = CADENCES[run.cadence];
  const tight = run.offsets.every((o) => o <= rule.tight);
  const n = run.items.length;
  if (n >= rule.minCharges + 1 && tight) return "high";
  if (n >= 3) return "medium";
  // Two yearly charges: medium when they were the same price.
  return run.items[0].amountCents === run.items[1].amountCents ? "medium" : "low";
}

/** Charges that can be part of a subscription: not fees, not plan installments, not $0. */
function isSubscriptionLike(t: StatementTransaction): boolean {
  return t.kind === "charge" && t.amountCents > 0 && !feeKind(t.description) && !bnplCharge(t.description);
}

function groupByMerchant(ts: StatementTransaction[]): Map<string, StatementTransaction[]> {
  const groups = new Map<string, StatementTransaction[]>();
  for (const t of ts) {
    const g = groups.get(t.merchantKey);
    if (g) g.push(t);
    else groups.set(t.merchantKey, [t]);
  }
  for (const g of groups.values()) g.sort((a, b) => compareISO(a.date, b.date) || a.amountCents - b.amountCents);
  return groups;
}

/**
 * One exact price throughout, or one exact price held for three charges or
 * more and then a real rise (at least 3% and $0.50) to another.
 */
function exactPrices(run: Run): boolean {
  const a = run.items.map((t) => t.amountCents);
  const changes: number[] = [];
  for (let k = 1; k < a.length; k++) if (a[k] !== a[k - 1]) changes.push(k);
  if (changes.length === 0) return true;
  if (changes.length > 1 || changes[0] < 3) return false;
  const [from, to] = [a[changes[0] - 1], a[changes[0]]];
  return to - from >= 50 && (to - from) * 100 >= from * 3;
}

/**
 * A chain that only looks regular: a shop visited often, at prices that
 * happen to line up. When the merchant charges as often outside the chain
 * as in it, over the same weeks, the chain needs one more charge than
 * usual and an exact price (with at most one real rise). A merchant that
 * only charges on its cycle keeps the 10% allowance, for tax or a bill
 * that moves a little.
 */
function isNoise(run: Run, group: StatementTransaction[], days: number[]): boolean {
  const inRun = new Set(run.items.map((t) => t.id));
  const from = dayNumber(run.items[0].date);
  const to = dayNumber(run.items.at(-1)!.date);
  let others = 0;
  for (let j = firstAtOrAfter(days, from, 0); j < group.length && days[j] <= to; j++) {
    if (!inRun.has(group[j].id) && ++others >= run.items.length) break;
  }
  if (others < run.items.length) return false;
  return run.items.length < CADENCES[run.cadence].minCharges + 1 || !exactPrices(run);
}

/** The last day the statements cover: the latest date on any row. */
export function statementEnd(ts: StatementTransaction[]): ISODate | null {
  let end: ISODate | null = null;
  for (const t of ts) if (!end || t.date > end) end = t.date;
  return end;
}

/**
 * Every recurring charge: the same merchant at intervals that cluster
 * around a week, two weeks, a month (±4 days), three months or a year, the
 * amounts within 10% of each other (one step up in price allowed). Three
 * charges or more, or two for yearly. A merchant can have more than one
 * (two Apple subscriptions at different prices).
 */
export function findRecurring(transactions: StatementTransaction[]): RecurringCharge[] {
  const end = statementEnd(transactions);
  const out: RecurringCharge[] = [];
  for (const [key, group] of groupByMerchant(transactions.filter(isSubscriptionLike))) {
    const days = group.map((t) => dayNumber(t.date));
    const none = new Set<string>();
    // Every chain worth having, from every start, once. A charge already
    // inside a chain of the same cadence would only start that chain's
    // tail, so it isn't tried as a start again.
    const candidates: Run[] = [];
    for (const c of CADENCE_ORDER) {
      const inside = new Set<string>();
      for (let s = 0; s < group.length; s++) {
        if (inside.has(group[s].id)) continue;
        const run = walk(group, days, none, s, c);
        for (const t of run.items.slice(1)) inside.add(t.id);
        if (run.items.length >= CADENCES[c].minCharges && !isNoise(run, group, days)) candidates.push(run);
      }
    }
    // The longest chain wins; on a tie, the one that ends later, then the
    // shorter cadence. A chain that shares a charge with one already taken
    // is left out, so a merchant can have two (Apple at $2.99 and $10.99).
    candidates.sort(
      (a, b) =>
        b.items.length - a.items.length ||
        b.items.at(-1)!.date.localeCompare(a.items.at(-1)!.date) ||
        CADENCE_ORDER.indexOf(a.cadence) - CADENCE_ORDER.indexOf(b.cadence),
    );
    const used = new Set<string>();
    for (const best of candidates) {
      if (best.items.some((t) => used.has(t.id))) continue;
      for (const t of best.items) used.add(t.id);
      const last = best.items.at(-1)!;
      const next = stepFrom(last.date, best.cadence);
      out.push({
        merchant: last.merchant,
        merchantKey: key,
        cadence: best.cadence,
        charges: best.items.map(asCharge),
        latestCents: last.amountCents,
        latestDate: last.date,
        nextExpected: next,
        confidence: confidenceOf(best),
        active: !!end && daysBetweenISO(next, end) <= CADENCES[best.cadence].tolerance,
      });
    }
  }
  return out.sort((a, b) => b.latestDate.localeCompare(a.latestDate) || a.merchant.localeCompare(b.merchant));
}

/** Whether a subscription in Stacked is this recurring charge. */
export function isTracked(r: Pick<RecurringCharge, "merchant">, subscriptions: Subscription[]): boolean {
  return subscriptions.some((s) => sameMerchant(s.name, r.merchant));
}

// ---------------------------------------------------------------------------
// Price hikes
// ---------------------------------------------------------------------------

export interface PriceHike {
  merchant: string;
  merchantKey: string;
  cadence: Cadence;
  oldCents: number;
  newCents: number;
  /** The first charge at the new price. */
  changedOn: ISODate;
  addedPerYearCents: number;
  tracked: boolean;
}

/**
 * The latest price is above the one before by at least $0.50 and at least
 * 3%. The old price has to have held for two charges in a row (one for
 * yearly), so a bill that moves a little every month isn't a price rise.
 */
export function priceHike(r: RecurringCharge): Omit<PriceHike, "tracked"> | null {
  const a = r.charges.map((c) => c.amountCents);
  const latest = a.at(-1)!;
  let i = a.length - 1;
  while (i > 0 && a[i - 1] === latest) i--;
  if (i === 0) return null;
  const old = a[i - 1];
  const held = r.cadence === "yearly" || (i >= 2 && a[i - 2] === old);
  if (!held || latest - old < 50 || (latest - old) * 100 < old * 3) return null;
  return {
    merchant: r.merchant,
    merchantKey: r.merchantKey,
    cadence: r.cadence,
    oldCents: old,
    newCents: latest,
    changedOn: r.charges[i].date,
    addedPerYearCents: (latest - old) * CADENCES[r.cadence].perYear,
  };
}

// ---------------------------------------------------------------------------
// Trials that turned into charges
// ---------------------------------------------------------------------------

export interface TrialConversion {
  merchant: string;
  merchantKey: string;
  trial: Charge;
  charge: Charge;
  /** The days between them. */
  days: number;
  /** When the full-price charge is part of a recurring charge. */
  cadence: Cadence | null;
  tracked: boolean;
}

export const TRIAL_MAX_CENTS = 100;

/**
 * $1.00 or less, then a full-price charge (more than $1.00) from the same
 * merchant 3 to 35 days later. The small one has to be the first time the
 * merchant appears, so a cheap monthly add-on isn't a trial every month.
 */
export function findTrials(transactions: StatementTransaction[], recurring: RecurringCharge[]): Omit<TrialConversion, "tracked">[] {
  const out: Omit<TrialConversion, "tracked">[] = [];
  const cadenceOf = new Map<string, Cadence>();
  for (const r of recurring) for (const c of r.charges) cadenceOf.set(c.id, r.cadence);
  const charges = transactions.filter((t) => t.kind === "charge" && t.amountCents >= 0 && !feeKind(t.description) && !bnplCharge(t.description));
  for (const group of groupByMerchant(charges).values()) {
    const first = group[0];
    if (first.amountCents > TRIAL_MAX_CENTS) continue;
    const next = group.find((t) => {
      const d = daysBetweenISO(first.date, t.date);
      return t !== first && d >= 3 && d <= 35 && t.amountCents > TRIAL_MAX_CENTS;
    });
    if (!next) continue;
    out.push({
      merchant: next.merchant,
      merchantKey: next.merchantKey,
      trial: asCharge(first),
      charge: asCharge(next),
      days: daysBetweenISO(first.date, next.date),
      cadence: cadenceOf.get(next.id) ?? null,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Worth a look
// ---------------------------------------------------------------------------

export type LookItem =
  | { kind: "duplicate"; merchant: string; merchantKey: string; charges: Charge[] }
  | { kind: "unusual"; merchant: string; merchantKey: string; charge: Charge; usualCents: number }
  | { kind: "small-unknown"; merchant: string; merchantKey: string; charge: Charge }
  | { kind: "fee"; merchant: string; merchantKey: string; charge: Charge; fee: FeeKind };

export const DUPLICATE_DAYS = 2;
export const SMALL_MIN_CENTS = 1;
export const SMALL_MAX_CENTS = 199;
/** An amount more than this times the merchant's usual... */
export const UNUSUAL_FACTOR = 2;
/** ...and with at least this many other charges to say what usual is. */
export const UNUSUAL_MIN_HISTORY = 3;

/** The median of a sorted list with one copy of `value` taken out, without copying it. */
export function medianWithout(sorted: number[], value: number): number {
  let p = firstAtOrAfter(sorted, value, 0);
  if (sorted[p] !== value) p = -1;
  const n = sorted.length - (p === -1 ? 0 : 1);
  const at = (k: number) => (p === -1 || k < p ? sorted[k] : sorted[k + 1]);
  const m = n >> 1;
  return n % 2 ? at(m) : Math.round((at(m - 1) + at(m)) / 2);
}

/** Exact duplicates: same merchant and amount within 2 days, each run of them once. */
export function findDuplicates(transactions: StatementTransaction[]): LookItem[] {
  const out: LookItem[] = [];
  const charges = transactions.filter((t) => t.kind === "charge" && t.amountCents > 0);
  for (const group of groupByMerchant(charges).values()) {
    const byAmount = new Map<number, StatementTransaction[]>();
    for (const t of group) {
      const list = byAmount.get(t.amountCents);
      if (list) list.push(t);
      else byAmount.set(t.amountCents, [t]);
    }
    for (const list of byAmount.values()) {
      let run: StatementTransaction[] = [];
      const flush = () => {
        if (run.length >= 2) out.push({ kind: "duplicate", merchant: run[0].merchant, merchantKey: run[0].merchantKey, charges: run.map(asCharge) });
        run = [];
      };
      for (const t of list) {
        if (run.length && daysBetweenISO(run.at(-1)!.date, t.date) > DUPLICATE_DAYS) flush();
        run.push(t);
      }
      flush();
    }
  }
  return out;
}

/**
 * An amount more than twice what the merchant usually charges (the median
 * of its other charges, at least three of them), and at least $5.00 more.
 */
export function findUnusual(transactions: StatementTransaction[]): LookItem[] {
  const out: LookItem[] = [];
  const charges = transactions.filter((t) => t.kind === "charge" && t.amountCents > 0 && !feeKind(t.description) && !bnplCharge(t.description));
  for (const group of groupByMerchant(charges).values()) {
    if (group.length < UNUSUAL_MIN_HISTORY + 1) continue;
    const sorted = group.map((t) => t.amountCents).sort((a, b) => a - b);
    for (const t of group) {
      const usual = medianWithout(sorted, t.amountCents);
      if (t.amountCents > usual * UNUSUAL_FACTOR && t.amountCents - usual >= 500) {
        out.push({ kind: "unusual", merchant: t.merchant, merchantKey: t.merchantKey, charge: asCharge(t), usualCents: usual });
      }
    }
  }
  return out;
}

/**
 * A charge from $0.01 to $1.99 from a merchant that appears nowhere else
 * in the statements: the kind of small charge used to test a card number.
 * A small first charge followed by full price is a trial instead.
 */
export function findSmallUnknown(transactions: StatementTransaction[], trialIds: Set<string>): LookItem[] {
  const out: LookItem[] = [];
  const charges = transactions.filter((t) => t.kind === "charge" && !feeKind(t.description) && !bnplCharge(t.description));
  for (const group of groupByMerchant(charges).values()) {
    if (group.length !== 1) continue;
    const t = group[0];
    if (t.amountCents < SMALL_MIN_CENTS || t.amountCents > SMALL_MAX_CENTS || trialIds.has(t.id)) continue;
    out.push({ kind: "small-unknown", merchant: t.merchant, merchantKey: t.merchantKey, charge: asCharge(t) });
  }
  return out;
}

/** Overdraft fees, late fees, interest charges and foreign transaction fees. */
export function findFees(transactions: StatementTransaction[]): LookItem[] {
  const out: LookItem[] = [];
  for (const t of transactions) {
    if (t.kind !== "charge" || t.amountCents <= 0) continue;
    const fee = feeKind(t.description);
    if (fee) out.push({ kind: "fee", merchant: FEE_LABELS[fee], merchantKey: t.merchantKey, charge: asCharge(t), fee });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Buy Now, Pay Later
// ---------------------------------------------------------------------------

export type BnplItem =
  | {
      kind: "matched";
      provider: BnplProvider;
      charge: Charge;
      planId: string;
      merchant: string;
      /** Installment index (generatePayments order). */
      index: number;
      installmentCount: number;
      dueDate: ISODate;
    }
  | {
      kind: "unmatched";
      provider: BnplProvider;
      /** The store, when the statement names it. */
      store: string | null;
      /** Every charge at this amount from this provider and store, oldest first. */
      charges: Charge[];
      amountCents: number;
    };

export const BNPL_DAYS = 3;
export const BNPL_CENTS = 1;

const scheduled = (p: Payment) => p.scheduledCents ?? p.amountCents;

/**
 * Each Buy Now, Pay Later charge matched to a plan's installment: the same
 * provider, the amount within $0.01 and the date within 3 days. An
 * installment already marked paid is left out (there's nothing to do).
 * Charges no plan matches are grouped by provider, store and amount into
 * one plan to add.
 */
export function findBnpl(transactions: StatementTransaction[], plans: WatchdogPlan[]): BnplItem[] {
  const out: BnplItem[] = [];
  const claimed = new Set<string>();
  const unmatched = new Map<string, { provider: BnplProvider; store: string | null; charges: StatementTransaction[] }>();
  const bnpl = transactions
    .filter((t) => t.kind === "charge" && t.amountCents > 0)
    .map((t) => ({ t, b: bnplCharge(t.description) }))
    .filter((x): x is { t: StatementTransaction; b: NonNullable<ReturnType<typeof bnplCharge>> } => x.b !== null)
    .sort((x, y) => compareISO(x.t.date, y.t.date));

  for (const { t, b } of bnpl) {
    let best: { plan: Plan; payment: Payment; index: number; days: number } | null = null;
    for (const { plan, payments } of plans) {
      if (plan.provider !== b.provider) continue;
      for (let index = 0; index < payments.length; index++) {
        const p = payments[index];
        if (claimed.has(p.id)) continue;
        if (Math.abs(scheduled(p) - t.amountCents) > BNPL_CENTS) continue;
        const days = Math.abs(daysBetweenISO(p.dueDate, t.date));
        if (days > BNPL_DAYS) continue;
        if (!best || days < best.days) best = { plan, payment: p, index, days };
      }
    }
    if (best) {
      const { plan, payment, index } = best;
      claimed.add(payment.id);
      if (payment.status === "paid") continue;
      out.push({
        kind: "matched",
        provider: b.provider,
        charge: asCharge(t),
        planId: plan.id,
        merchant: plan.merchant,
        index,
        installmentCount: plan.installmentCount,
        dueDate: payment.dueDate,
      });
      continue;
    }
    const key = `${b.provider}|${b.store ? merchantKey(b.store) : ""}|${t.amountCents}`;
    const g = unmatched.get(key);
    if (g) g.charges.push(t);
    else unmatched.set(key, { provider: b.provider, store: b.store, charges: [t] });
  }
  for (const g of unmatched.values()) {
    out.push({ kind: "unmatched", provider: g.provider, store: g.store, charges: g.charges.map(asCharge), amountCents: g.charges[0].amountCents });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Findings and the report
// ---------------------------------------------------------------------------

export type FindingSection = "untracked" | "hikes" | "trials" | "look" | "bnpl" | "loans";

export interface Finding<T> {
  /** Stable across imports: what "This is normal" stores. */
  id: string;
  section: FindingSection;
  /** "Netflix", "Late fee", "Afterpay, Nike". */
  title: string;
  /** The amounts and dates, short: "$15.49 every month". */
  detail: string;
  /** One plain, factual sentence. */
  sentence: string;
  /** The latest date involved, for ordering. */
  date: ISODate;
  data: T;
}

export interface WatchdogReport {
  untracked: Finding<RecurringCharge>[];
  hikes: Finding<PriceHike>[];
  trials: Finding<TrialConversion>[];
  look: Finding<LookItem>[];
  bnpl: Finding<BnplItem>[];
  loans: Finding<LoanPayments>[];
  /** Every recurring charge found, tracked or not. */
  recurring: RecurringCharge[];
  untrackedMonthlyCents: number;
  hikesYearlyCents: number;
  /** The first and last day the statements cover. */
  from: ISODate | null;
  to: ISODate | null;
  /** How many findings "This is normal" is hiding. */
  dismissedCount: number;
}

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

function day(d: ISODate, today: ISODate) {
  return formatDueDate(d, today);
}

export function untrackedId(r: Pick<RecurringCharge, "merchantKey" | "cadence" | "latestCents">): string {
  return `untracked:${r.merchantKey}:${r.cadence}:${r.latestCents}`;
}

/**
 * Whether "This is normal" was said about this finding. A recurring charge
 * dismissed at one price stays dismissed at a nearby one (within 25%): a
 * price change shows under Price went up, not here again.
 */
function isDismissed(id: string, dismissed: Set<string>): boolean {
  if (dismissed.has(id)) return true;
  if (!id.startsWith("untracked:")) return false;
  const [, key, cadence, cents] = id.split(":");
  const n = Number(cents);
  for (const d of dismissed) {
    const [kind, k, c, dc] = d.split(":");
    if (kind === "untracked" && k === key && c === cadence && Math.abs(Number(dc) - n) * 4 <= Math.max(n, Number(dc))) return true;
  }
  return false;
}

function untrackedFinding(r: RecurringCharge, today: ISODate): Finding<RecurringCharge> {
  const n = r.charges.length;
  const amounts = new Set(r.charges.map((c) => c.amountCents));
  const price = amounts.size === 1 ? formatCents(r.latestCents) : `${formatCents(r.latestCents)} lately`;
  return {
    id: untrackedId(r),
    section: "untracked",
    title: r.merchant,
    detail: `${formatCents(r.latestCents)} ${perCadence(r.cadence)}`,
    sentence: `Charged ${price} ${cadencePhrase(r.cadence)}, ${times(n)} since ${day(r.charges[0].date, today)}. The next charge would be around ${day(r.nextExpected, today)}.`,
    date: r.latestDate,
    data: r,
  };
}

function hikeFinding(h: PriceHike, today: ISODate): Finding<PriceHike> {
  return {
    id: `hike:${h.merchantKey}:${h.changedOn}:${h.newCents}`,
    section: "hikes",
    title: h.merchant,
    detail: `${formatCents(h.oldCents)} to ${formatCents(h.newCents)}`,
    sentence: `Went from ${formatCents(h.oldCents)} to ${formatCents(h.newCents)} ${perCadence(h.cadence)} on ${day(h.changedOn, today)}. That's ${formatCents(h.addedPerYearCents)} more a year.`,
    date: h.changedOn,
    data: h,
  };
}

function trialFinding(t: TrialConversion, today: ISODate): Finding<TrialConversion> {
  const then = t.cadence ? `, and it has charged ${formatCents(t.charge.amountCents)} ${cadencePhrase(t.cadence)} since` : "";
  return {
    id: `trial:${t.merchantKey}:${t.trial.date}:${t.trial.amountCents}`,
    section: "trials",
    title: t.merchant,
    detail: `${formatCents(t.trial.amountCents)}, then ${formatCents(t.charge.amountCents)}`,
    sentence: `A ${formatCents(t.trial.amountCents)} charge on ${day(t.trial.date, today)}, then ${formatCents(t.charge.amountCents)} on ${day(t.charge.date, today)}, ${t.days} days later${then}.`,
    date: t.charge.date,
    data: t,
  };
}

function lookFinding(item: LookItem, today: ISODate): Finding<LookItem> {
  switch (item.kind) {
    case "duplicate": {
      const c = item.charges;
      const dates = c[0].date === c.at(-1)!.date ? `on ${day(c[0].date, today)}` : `between ${day(c[0].date, today)} and ${day(c.at(-1)!.date, today)}`;
      return {
        id: `duplicate:${c[0].id}`,
        section: "look",
        title: item.merchant,
        detail: `${formatCents(c[0].amountCents)} ${times(c.length)}`,
        sentence: `Charged ${formatCents(c[0].amountCents)} ${times(c.length)} ${dates}.`,
        date: c.at(-1)!.date,
        data: item,
      };
    }
    case "unusual":
      return {
        id: `unusual:${item.charge.id}`,
        section: "look",
        title: item.merchant,
        detail: formatCents(item.charge.amountCents),
        sentence: `${formatCents(item.charge.amountCents)} on ${day(item.charge.date, today)}. Other charges here are around ${formatCents(item.usualCents)}.`,
        date: item.charge.date,
        data: item,
      };
    case "small-unknown":
      return {
        id: `small:${item.charge.id}`,
        section: "look",
        title: item.merchant,
        detail: formatCents(item.charge.amountCents),
        sentence: `A ${formatCents(item.charge.amountCents)} charge on ${day(item.charge.date, today)}, the only one from this merchant in your statements. Small one-off charges are sometimes used to test a card number.`,
        date: item.charge.date,
        data: item,
      };
    case "fee":
      return {
        id: `fee:${item.charge.id}`,
        section: "look",
        title: item.merchant,
        detail: formatCents(item.charge.amountCents),
        sentence: `${FEE_LABELS[item.fee]} of ${formatCents(item.charge.amountCents)} on ${day(item.charge.date, today)}.`,
        date: item.charge.date,
        data: item,
      };
  }
}

function bnplFinding(item: BnplItem, today: ISODate): Finding<BnplItem> {
  if (item.kind === "matched") {
    return {
      id: `bnpl:${item.charge.id}`,
      section: "bnpl",
      title: `${providerLabel(item.provider)}, ${item.merchant}`,
      detail: formatCents(item.charge.amountCents),
      sentence: `${formatCents(item.charge.amountCents)} on ${day(item.charge.date, today)} matches payment ${item.index + 1} of ${item.installmentCount}, due ${day(item.dueDate, today)}. It isn't marked paid yet.`,
      date: item.charge.date,
      data: item,
    };
  }
  const c = item.charges;
  const n = c.length;
  const when = n === 1 ? `on ${day(c[0].date, today)}` : `from ${day(c[0].date, today)} to ${day(c.at(-1)!.date, today)}`;
  return {
    id: `bnpl-plan:${item.provider}:${item.store ? merchantKey(item.store) : ""}:${item.amountCents}:${c[0].date}`,
    section: "bnpl",
    title: item.store ? `${providerLabel(item.provider)}, ${item.store}` : providerLabel(item.provider),
    detail: `${formatCents(item.amountCents)} ${times(n)}`,
    sentence: `${n === 1 ? "A charge" : `${n} charges`} of ${formatCents(item.amountCents)} ${when}. No plan in Stacked matches ${n === 1 ? "it" : "them"}.`,
    date: c.at(-1)!.date,
    data: item,
  };
}

function loanFinding(p: LoanPayments, today: ISODate): Finding<LoanPayments> {
  const n = p.payments.length;
  const last = p.payments.at(-1)!;
  return {
    id: `loan:${p.type}:${merchantKey(p.lender)}${p.type === "card" ? "" : `:${p.latestCents}`}`,
    section: "loans",
    title: p.type === "card" ? `${p.lender}, credit card` : p.lender,
    detail: formatCents(p.latestCents),
    sentence:
      n === 1
        ? `${formatCents(p.latestCents)} paid on ${day(last.date, today)}. It isn't on your Loans page.`
        : `Paid ${times(n)} since ${day(p.payments[0].date, today)}, most recently ${formatCents(p.latestCents)} on ${day(last.date, today)}. It isn't on your Loans page.`,
    date: last.date,
    data: p,
  };
}

const newestFirst = <T>(a: Finding<T>, b: Finding<T>) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title);

/** Everything the statements say, minus what the user called normal. */
export function buildReport(input: WatchdogInput): WatchdogReport {
  const { subscriptions, plans, today } = input;
  // Loan and card payments are their own section, never a "subscription".
  const transactions = input.transactions.filter((t) => !lenderPayment(t));
  const dismissed = new Set(input.dismissed);
  let dismissedCount = 0;
  const keep = <T>(f: Finding<T>) => {
    if (isDismissed(f.id, dismissed)) {
      dismissedCount++;
      return false;
    }
    return true;
  };

  const recurring = findRecurring(transactions);
  const active = recurring.filter((r) => r.active);

  const untracked = active
    .filter((r) => !isTracked(r, subscriptions))
    .map((r) => untrackedFinding(r, today))
    .filter(keep)
    .sort((a, b) => b.data.latestCents - a.data.latestCents || a.title.localeCompare(b.title));

  const hikes = active
    .map((r) => {
      const h = priceHike(r);
      return h && hikeFinding({ ...h, tracked: isTracked(r, subscriptions) }, today);
    })
    .filter((f): f is Finding<PriceHike> => !!f)
    .filter(keep)
    .sort(newestFirst);

  const trialList = findTrials(transactions, recurring);
  const trials = trialList
    .map((t) => trialFinding({ ...t, tracked: isTracked(t, subscriptions) }, today))
    .filter(keep)
    .sort(newestFirst);

  const trialIds = new Set(trialList.map((t) => t.trial.id));
  const look = [...findDuplicates(transactions), ...findUnusual(transactions), ...findSmallUnknown(transactions, trialIds), ...findFees(transactions)]
    .map((i) => lookFinding(i, today))
    .filter(keep)
    .sort(newestFirst);

  const bnpl = findBnpl(transactions, plans)
    .map((i) => bnplFinding(i, today))
    .filter(keep)
    .sort(newestFirst);

  const paid = findLoanPayments(input.transactions);
  const loans = paid
    .filter((p) => !isKnownDebt(p, input.debts ?? [], paid))
    .map((p) => loanFinding(p, today))
    .filter(keep)
    .sort(newestFirst);

  const dates = input.transactions.map((t) => t.date).sort();
  return {
    untracked,
    hikes,
    trials,
    look,
    bnpl,
    loans,
    recurring,
    untrackedMonthlyCents: untracked.reduce((s, f) => s + monthlyEquivalent(f.data.latestCents, f.data.cadence), 0),
    hikesYearlyCents: hikes.reduce((s, f) => s + f.data.addedPerYearCents, 0),
    from: dates[0] ?? null,
    to: dates.at(-1) ?? null,
    dismissedCount,
  };
}

/** How many findings the report shows. */
export function findingCount(r: WatchdogReport): number {
  return r.untracked.length + r.hikes.length + r.trials.length + r.look.length + r.bnpl.length + r.loans.length;
}

/**
 * The line at the top of the report: "4 subscriptions you aren't
 * tracking, $47.96 a month. Price hikes add $36.00 a year."
 */
export function reportSummary(r: WatchdogReport): string {
  const parts: string[] = [];
  const n = r.untracked.length;
  if (n > 0) {
    parts.push(`${n} ${n === 1 ? "subscription" : "subscriptions"} you aren't tracking, ${formatCents(r.untrackedMonthlyCents)} a month.`);
  } else {
    parts.push("Every recurring charge in your statements is in Subscriptions.");
  }
  if (r.hikes.length > 0) {
    parts.push(`Price ${r.hikes.length === 1 ? "hike adds" : "hikes add"} ${formatCents(r.hikesYearlyCents)} a year.`);
  }
  if (r.loans.length > 0) {
    parts.push(`${r.loans.length} ${r.loans.length === 1 ? "loan or card isn't" : "loans or cards aren't"} on your Loans page.`);
  }
  return parts.join(" ");
}

export const SECTION_TITLES: Record<FindingSection, string> = {
  untracked: "Subscriptions you aren't tracking",
  hikes: "Price went up",
  trials: "Trials that turned into charges",
  look: "Worth a look",
  bnpl: "Buy Now, Pay Later payments",
  loans: "Loan and card payments",
};

// ---------------------------------------------------------------------------
// Prefilled forms
// ---------------------------------------------------------------------------

const CATEGORY_BY_MERCHANT: Record<string, SubscriptionCategory> = {
  netflix: "streaming",
  hulu: "streaming",
  disneyplus: "streaming",
  max: "streaming",
  paramountplus: "streaming",
  peacock: "streaming",
  youtube: "streaming",
  amazonprime: "shopping",
  crunchyroll: "streaming",
  twitch: "streaming",
  spotify: "music",
  siriusxm: "music",
  audible: "news",
  kindle: "news",
  newyorktimes: "news",
  wallstreetjournal: "news",
  adobe: "software",
  microsoft: "software",
  openai: "software",
  anthropic: "software",
  github: "software",
  notion: "software",
  canva: "software",
  duolingo: "software",
  linkedin: "software",
  dropbox: "cloud",
  googleone: "cloud",
  apple: "cloud",
  xbox: "gaming",
  playstation: "gaming",
  nintendo: "gaming",
  steam: "gaming",
  peloton: "fitness",
  planetfitness: "fitness",
  doordash: "food",
  ubereats: "food",
  instacart: "food",
  grubhub: "food",
  hellofresh: "food",
  costco: "shopping",
};

const CYCLE_FOR: Record<Cadence, BillingCycle | null> = {
  weekly: "weekly",
  biweekly: null,
  monthly: "monthly",
  quarterly: "quarterly",
  yearly: "yearly",
};

/**
 * Add to Subscriptions, filled in from a recurring charge: the name, the
 * price, how often, and the next charge on or after today. Subscriptions
 * have no "every 2 weeks", so that becomes its monthly cost, with a note.
 */
export function subscriptionPrefill(
  r: Pick<RecurringCharge, "merchant" | "merchantKey" | "cadence" | "latestCents" | "latestDate">,
  today: ISODate,
): SubscriptionFormValues {
  let next = stepFrom(r.latestDate, r.cadence);
  for (let k = 2; next < today && k < 1000; k++) next = stepFrom(r.latestDate, r.cadence, k);
  const cycle = CYCLE_FOR[r.cadence];
  const base = defaultSubscriptionValues(today);
  return {
    ...base,
    name: r.merchant,
    price: centsToDollarInput(cycle ? r.latestCents : monthlyEquivalent(r.latestCents, r.cadence)),
    cycle: cycle ?? "monthly",
    nextRenewal: next,
    category: CATEGORY_BY_MERCHANT[r.merchantKey] ?? "other",
    notes: cycle ? "" : `Charged ${formatCents(r.latestCents)} every 2 weeks on my statement.`,
  };
}

/** A trial that turned into a charge, as a subscription: from its full-price charge. */
export function trialPrefill(t: Pick<TrialConversion, "merchant" | "merchantKey" | "charge" | "cadence">, today: ISODate): SubscriptionFormValues {
  return subscriptionPrefill(
    { merchant: t.merchant, merchantKey: t.merchantKey, cadence: t.cadence ?? "monthly", latestCents: t.charge.amountCents, latestDate: t.charge.date },
    today,
  );
}

/**
 * Add this plan, filled in from Buy Now, Pay Later charges no plan
 * matches: the provider's usual plan, its first payment on the first
 * charge, and the purchase as the installment times the number of
 * installments. The store is left to type when the statement doesn't say.
 */
export function planPrefill(item: Extract<BnplItem, { kind: "unmatched" }>, today: ISODate): PlanFormValues {
  const values = applyProviderPreset(defaultFormValues(today), item.provider);
  const count = Number(values.installmentCount);
  const first = item.charges[0].date;
  return {
    ...values,
    merchant: item.store ?? "",
    amount: centsToDollarInput(item.amountCents * count),
    // A monthly plan's first payment is a month after purchase.
    startDate: values.planType === "monthly" ? addMonthsISO(first, -1) : first,
  };
}
