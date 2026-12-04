import { addDaysISO, addMonthsISO, compareISO, daysBetweenISO } from "./dates";
import { formatCents, formatDueDate } from "./format";
import type {
  BillingCycle,
  ISODate,
  PricePoint,
  Subscription,
  SubscriptionCategory,
  SubscriptionStatus,
} from "./types";

/*
 * Subscriptions: what they cost, when they renew, which trials are about to
 * turn into charges, and which prices went up. Pure functions over stored
 * Subscription records; all date math is calendar dates (YYYY-MM-DD) and all
 * money integer cents, as in lib/schedule.ts.
 *
 * A subscription stores one renewal date, `nextRenewal`. Later renewals are
 * counted from it (never from each other), so a monthly renewal on the 31st
 * comes back to the 31st after a short month instead of drifting to the
 * 28th. A trial's charges start on `trialEnd`, the day it turns into a paid
 * subscription.
 */

export const BILLING_CYCLES: { value: BillingCycle; label: string }[] = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Every 3 months" },
  { value: "yearly", label: "Yearly" },
];

export const SUBSCRIPTION_STATUSES: { value: SubscriptionStatus; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "trial", label: "Free trial" },
  { value: "paused", label: "Paused" },
  { value: "cancelled", label: "Cancelled" },
];

export const SUBSCRIPTION_CATEGORIES: {
  value: SubscriptionCategory;
  label: string;
}[] = [
  { value: "streaming", label: "Streaming" },
  { value: "music", label: "Music" },
  { value: "software", label: "Apps and software" },
  { value: "cloud", label: "Cloud storage" },
  { value: "news", label: "News and reading" },
  { value: "fitness", label: "Fitness" },
  { value: "gaming", label: "Gaming" },
  { value: "food", label: "Food and delivery" },
  { value: "shopping", label: "Shopping and memberships" },
  { value: "other", label: "Other" },
];

export function categoryLabel(category: SubscriptionCategory): string {
  return SUBSCRIPTION_CATEGORIES.find((c) => c.value === category)?.label ?? "Other";
}

/** Charges a year, by cycle. A week is counted as 52 to a year. */
export const CHARGES_PER_YEAR: Record<BillingCycle, number> = {
  weekly: 52,
  monthly: 12,
  quarterly: 4,
  yearly: 1,
};

/** "a week", "a month", "every 3 months", "a year": after a price. */
export function cyclePhrase(cycle: BillingCycle): string {
  return {
    weekly: "a week",
    monthly: "a month",
    quarterly: "every 3 months",
    yearly: "a year",
  }[cycle];
}

/** "$15.49 a month". */
export function formatPrice(cents: number, cycle: BillingCycle): string {
  return `${formatCents(cents)} ${cyclePhrase(cycle)}`;
}

// ---------------------------------------------------------------------------
// Cost
// ---------------------------------------------------------------------------

/** What one subscription costs a year at its current price, in cents. */
export function yearlyCostCents(sub: Pick<Subscription, "priceCents" | "cycle">): number {
  return sub.priceCents * CHARGES_PER_YEAR[sub.cycle];
}

/**
 * What one subscription costs a month on average, in cents: a twelfth of
 * the yearly cost, rounded to the cent ($99 a year is $8.25 a month, $10 a
 * week $43.33).
 */
export function monthlyCostCents(sub: Pick<Subscription, "priceCents" | "cycle">): number {
  return Math.round(yearlyCostCents(sub) / 12);
}

/**
 * Whether it's costing money now: active, or a trial that has already
 * turned into a paid subscription (its end date has come). Paused and
 * cancelled ones cost nothing.
 */
export function isBilling(sub: Subscription, today: ISODate): boolean {
  if (sub.status === "active") return true;
  if (sub.status === "trial") return !!sub.trialEnd && sub.trialEnd <= today;
  return false;
}

/** A free trial that hasn't ended yet. */
export function isOpenTrial(sub: Subscription, today: ISODate): boolean {
  return sub.status === "trial" && (!sub.trialEnd || sub.trialEnd > today);
}

export interface SubscriptionTotals {
  /** Billing subscriptions, a month on average. */
  monthlyCents: number;
  /** Billing subscriptions, a year. */
  yearlyCents: number;
  /** How many are billing. */
  billingCount: number;
  /** Open free trials. */
  trialCount: number;
  /** What the open trials will add a month once they end. */
  trialMonthlyCents: number;
}

/**
 * Totals across subscriptions. The monthly total is a twelfth of the yearly
 * one, rounded once, so the two always agree.
 */
export function subscriptionTotals(
  subs: Subscription[],
  today: ISODate,
): SubscriptionTotals {
  const billing = subs.filter((s) => isBilling(s, today));
  const trials = subs.filter((s) => isOpenTrial(s, today));
  const yearlyCents = billing.reduce((sum, s) => sum + yearlyCostCents(s), 0);
  const trialYearly = trials.reduce((sum, s) => sum + yearlyCostCents(s), 0);
  return {
    monthlyCents: Math.round(yearlyCents / 12),
    yearlyCents,
    billingCount: billing.length,
    trialCount: trials.length,
    trialMonthlyCents: Math.round(trialYearly / 12),
  };
}

// ---------------------------------------------------------------------------
// Renewals
// ---------------------------------------------------------------------------

/** The `n`th renewal counted from `anchor` (n = 0 is the anchor itself). */
export function renewalAfter(anchor: ISODate, cycle: BillingCycle, n: number): ISODate {
  switch (cycle) {
    case "weekly":
      return addDaysISO(anchor, 7 * n);
    case "monthly":
      return addMonthsISO(anchor, n);
    case "quarterly":
      return addMonthsISO(anchor, 3 * n);
    case "yearly":
      return addMonthsISO(anchor, 12 * n);
  }
}

/** Where a subscription's charges are counted from. */
function chargeAnchor(sub: Subscription): ISODate {
  return sub.status === "trial" && sub.trialEnd ? sub.trialEnd : sub.nextRenewal;
}

/** The index of the first renewal on or after `today`. */
function firstIndexFrom(anchor: ISODate, cycle: BillingCycle, today: ISODate): number {
  if (anchor >= today) return 0;
  // A close estimate from the day count, then step to the exact one.
  const days = daysBetweenISO(anchor, today);
  const perCycle = { weekly: 7, monthly: 30.44, quarterly: 91.31, yearly: 365.25 }[cycle];
  let n = Math.max(0, Math.floor(days / perCycle) - 1);
  while (renewalAfter(anchor, cycle, n) < today) n++;
  return n;
}

/**
 * The next day it will charge, on or after `today`, or null when it won't
 * (paused or cancelled). A renewal date that has passed rolls forward a
 * cycle at a time, so a stored date never goes stale.
 */
export function nextChargeDate(sub: Subscription, today: ISODate): ISODate | null {
  if (sub.status === "paused" || sub.status === "cancelled") return null;
  const anchor = chargeAnchor(sub);
  return renewalAfter(anchor, sub.cycle, firstIndexFrom(anchor, sub.cycle, today));
}

export interface Renewal {
  subscription: Subscription;
  date: ISODate;
  amountCents: number;
  /** The first charge after a free trial ends. */
  afterTrial: boolean;
}

/**
 * Every charge from `today` through `today + days`, soonest first (then by
 * name). A weekly subscription can appear more than once.
 */
export function upcomingRenewals(
  subs: Subscription[],
  today: ISODate,
  days = 30,
): Renewal[] {
  const end = addDaysISO(today, days);
  const out: Renewal[] = [];
  for (const sub of subs) {
    if (sub.status === "paused" || sub.status === "cancelled") continue;
    const anchor = chargeAnchor(sub);
    for (let n = firstIndexFrom(anchor, sub.cycle, today); ; n++) {
      const date = renewalAfter(anchor, sub.cycle, n);
      if (date > end) break;
      out.push({
        subscription: sub,
        date,
        amountCents: sub.priceCents,
        afterTrial: sub.status === "trial" && date === sub.trialEnd,
      });
    }
  }
  return out.sort(
    (a, b) =>
      compareISO(a.date, b.date) ||
      a.subscription.name.localeCompare(b.subscription.name),
  );
}

/** The soonest charge across all subscriptions, or null. */
export function nextRenewal(subs: Subscription[], today: ISODate): Renewal | null {
  let best: Renewal | null = null;
  for (const sub of subs) {
    const date = nextChargeDate(sub, today);
    if (!date) continue;
    if (
      !best ||
      date < best.date ||
      (date === best.date && sub.name.localeCompare(best.subscription.name) < 0)
    ) {
      best = {
        subscription: sub,
        date,
        amountCents: sub.priceCents,
        afterTrial: sub.status === "trial" && date === sub.trialEnd,
      };
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Trials
// ---------------------------------------------------------------------------

export interface TrialEnding {
  subscription: Subscription;
  endDate: ISODate;
  /** 0 = ends today, 1 = tomorrow. */
  daysLeft: number;
}

/** Open trials that end within `days` (today included), soonest first. */
export function trialsEndingSoon(
  subs: Subscription[],
  today: ISODate,
  days = 7,
): TrialEnding[] {
  return subs
    .filter((s): s is Subscription & { trialEnd: ISODate } =>
      s.status === "trial" && !!s.trialEnd && s.trialEnd >= today,
    )
    .map((s) => ({
      subscription: s,
      endDate: s.trialEnd,
      daysLeft: daysBetweenISO(today, s.trialEnd),
    }))
    .filter((t) => t.daysLeft <= days)
    .sort(
      (a, b) =>
        a.daysLeft - b.daysLeft ||
        a.subscription.name.localeCompare(b.subscription.name),
    );
}

/** "today", "tomorrow", "in 3 days". */
export function inDays(days: number): string {
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

/** When a charge lands, for a sentence: "today", "tomorrow", "Dec 15". */
export function renewalWhen(date: ISODate, today: ISODate): string {
  const days = daysBetweenISO(today, date);
  return days <= 1 ? inDays(days) : formatDueDate(date, today);
}

// ---------------------------------------------------------------------------
// Price changes
// ---------------------------------------------------------------------------

export interface PriceChange {
  fromCents: number;
  toCents: number;
  /** The day the new price started. */
  date: ISODate;
  /** Percent change, one decimal place: 9.1 for $10.99 to $11.99. */
  percent: number;
  /** What the change adds a year (negative for a drop), in cents. */
  perYearCents: number;
}

/** The history oldest first, one price per day (the last one logged wins). */
export function sortedHistory(history: PricePoint[]): PricePoint[] {
  const byDate = new Map<ISODate, number>();
  for (const p of history) byDate.set(p.date, p.priceCents);
  return [...byDate.entries()]
    .sort(([a], [b]) => compareISO(a, b))
    .map(([date, priceCents]) => ({ date, priceCents }));
}

/** Compares two prices on the same cycle. */
export function priceChange(
  fromCents: number,
  toCents: number,
  cycle: BillingCycle,
  date: ISODate,
): PriceChange {
  const percent =
    fromCents === 0 ? 0 : Math.round(((toCents - fromCents) / fromCents) * 1000) / 10;
  return {
    fromCents,
    toCents,
    date,
    percent,
    perYearCents: (toCents - fromCents) * CHARGES_PER_YEAR[cycle],
  };
}

/**
 * The most recent change in the price history: the last price against the
 * one before it. Null with fewer than two prices or when the last entry
 * didn't change the price.
 */
export function latestPriceChange(sub: Subscription): PriceChange | null {
  const history = sortedHistory(sub.priceHistory);
  if (history.length < 2) return null;
  const [before, last] = history.slice(-2);
  if (before.priceCents === last.priceCents) return null;
  return priceChange(before.priceCents, last.priceCents, sub.cycle, last.date);
}

/**
 * Price increases that started within the last `days` (and not in the
 * future), newest first. Cancelled subscriptions are left out.
 */
export function recentPriceIncreases(
  subs: Subscription[],
  today: ISODate,
  days = 30,
): { subscription: Subscription; change: PriceChange }[] {
  const since = addDaysISO(today, -days);
  return subs
    .filter((s) => s.status !== "cancelled")
    .map((subscription) => ({ subscription, change: latestPriceChange(subscription) }))
    .filter(
      (x): x is { subscription: Subscription; change: PriceChange } =>
        !!x.change &&
        x.change.toCents > x.change.fromCents &&
        x.change.date >= since &&
        x.change.date <= today,
    )
    .sort(
      (a, b) =>
        compareISO(b.change.date, a.change.date) ||
        a.subscription.name.localeCompare(b.subscription.name),
    );
}

/** "Up 9.1%, $12.00 more a year" or "Down 20%, $24.00 less a year". */
export function describePriceChange(change: PriceChange): string {
  const up = change.toCents > change.fromCents;
  const percent = `${Math.abs(change.percent).toLocaleString("en-US")}%`;
  const year = formatCents(Math.abs(change.perYearCents));
  return up
    ? `Up ${percent}, ${year} more a year`
    : `Down ${percent}, ${year} less a year`;
}

// ---------------------------------------------------------------------------
// Changes
// ---------------------------------------------------------------------------

/**
 * The subscription with a new price from `date`: the price is logged in its
 * history (replacing one already logged that day) and becomes the current
 * price when it's the latest.
 */
export function withPriceChange(
  sub: Subscription,
  newPriceCents: number,
  date: ISODate,
): Subscription {
  const history = sortedHistory([
    ...sub.priceHistory,
    { date, priceCents: newPriceCents },
  ]);
  return { ...sub, priceHistory: history, priceCents: history.at(-1)!.priceCents };
}

/** The subscription marked cancelled (it stays in the list, costing nothing). */
export function withCancelled(sub: Subscription): Subscription {
  return { ...sub, status: "cancelled" };
}

// ---------------------------------------------------------------------------
// Sorting and alerts
// ---------------------------------------------------------------------------

const STATUS_ORDER: Record<SubscriptionStatus, number> = {
  trial: 0,
  active: 0,
  paused: 1,
  cancelled: 2,
};

/**
 * The list order: active ones and trials first, soonest charge first, then
 * paused, then cancelled, each by name.
 */
export function sortSubscriptions(subs: Subscription[], today: ISODate): Subscription[] {
  return [...subs].sort((a, b) => {
    const s = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (s) return s;
    const da = nextChargeDate(a, today);
    const db = nextChargeDate(b, today);
    if (da && db && da !== db) return compareISO(da, db);
    return a.name.localeCompare(b.name);
  });
}

export type SubscriptionAlertKind = "trial-ending" | "renews-tomorrow" | "price-up";

export interface SubscriptionAlert {
  kind: SubscriptionAlertKind;
  subscriptionId: string;
  /** One line: "Disney+ trial ends in 3 days". */
  title: string;
  /** The amount behind it: "Then $13.99 a month". */
  detail: string;
}

/** A trial ending within this many days goes on the bell. */
export const TRIAL_ALERT_DAYS = 3;
/** A price rise from within this many days goes on the bell. */
export const PRICE_ALERT_DAYS = 30;

/**
 * What the bell lists: trials ending within 3 days, anything that renews
 * tomorrow, and price rises from the last 30 days. Trials first, then
 * renewals, then prices. A trial ending tomorrow is listed once, as a trial.
 */
export function subscriptionAlerts(
  subs: Subscription[],
  today: ISODate,
): SubscriptionAlert[] {
  const trials = trialsEndingSoon(subs, today, TRIAL_ALERT_DAYS).map(
    ({ subscription: s, daysLeft }): SubscriptionAlert => ({
      kind: "trial-ending",
      subscriptionId: s.id,
      title: `${s.name} trial ends ${inDays(daysLeft)}`,
      detail: `Then ${formatPrice(s.priceCents, s.cycle)}`,
    }),
  );
  const trialIds = new Set(trials.map((t) => t.subscriptionId));
  const tomorrow = addDaysISO(today, 1);
  const renewals = upcomingRenewals(subs, today, 1)
    .filter((r) => r.date === tomorrow && !trialIds.has(r.subscription.id))
    .map(
      ({ subscription: s }): SubscriptionAlert => ({
        kind: "renews-tomorrow",
        subscriptionId: s.id,
        title: `${s.name} renews tomorrow`,
        detail: formatPrice(s.priceCents, s.cycle),
      }),
    );
  const prices = recentPriceIncreases(subs, today, PRICE_ALERT_DAYS).map(
    ({ subscription: s, change }): SubscriptionAlert => ({
      kind: "price-up",
      subscriptionId: s.id,
      title: `${s.name} went up to ${formatPrice(change.toCents, s.cycle)}`,
      detail: `From ${formatCents(change.fromCents)} on ${formatDueDate(change.date, today)}, ${formatCents(change.perYearCents)} more a year`,
    }),
  );
  return [...trials, ...renewals, ...prices];
}

// ---------------------------------------------------------------------------
// What a card says
// ---------------------------------------------------------------------------

export interface SubscriptionState {
  /** A tag beside the text, for anything that isn't simply active. */
  tag: "Trial" | "Paused" | "Cancelled" | null;
  /** "Renews tomorrow", "Renews Dec 15", "Ends in 3 days", "Not charging". */
  text: string;
  /** The price read the other way: "$185.88 a year", "Then $13.99 a month". */
  aside: string | null;
}

/** How a subscription stands today, in words, for its card. */
export function subscriptionState(sub: Subscription, today: ISODate): SubscriptionState {
  if (sub.status === "paused") return { tag: "Paused", text: "Not charging", aside: null };
  if (sub.status === "cancelled") return { tag: "Cancelled", text: "Not charging", aside: null };
  if (isOpenTrial(sub, today) || (sub.status === "trial" && sub.trialEnd === today)) {
    return {
      tag: "Trial",
      text: `Ends ${inDays(daysBetweenISO(today, sub.trialEnd!))}`,
      aside: `Then ${formatPrice(sub.priceCents, sub.cycle)}`,
    };
  }
  const next = nextChargeDate(sub, today)!;
  return {
    tag: null,
    text: `Renews ${renewalWhen(next, today)}`,
    aside:
      sub.cycle === "monthly"
        ? `${formatCents(yearlyCostCents(sub))} a year`
        : `${formatCents(monthlyCostCents(sub))} a month`,
  };
}

// ---------------------------------------------------------------------------
// Summary tiles
// ---------------------------------------------------------------------------

export type SubscriptionTileKey = "monthly" | "next" | "trials" | "prices";

export interface SubscriptionTile {
  key: SubscriptionTileKey;
  label: string;
  cents: number;
  context: string;
}

/**
 * The four tiles on the Subscriptions page: the monthly total, the next
 * renewal, what free trials add once they end, and what recent price rises
 * add a year.
 */
export function buildSubscriptionTiles(
  subs: Subscription[],
  today: ISODate,
): SubscriptionTile[] {
  const totals = subscriptionTotals(subs, today);
  const next = nextRenewal(subs, today);
  const trials = trialsEndingSoon(subs, today, 30);
  const rises = recentPriceIncreases(subs, today, PRICE_ALERT_DAYS);
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return [
    {
      key: "monthly",
      label: "Monthly total",
      cents: totals.monthlyCents,
      context: `${totals.billingCount} charging now, ${formatCents(totals.yearlyCents)} a year`,
    },
    {
      key: "next",
      label: "Next renewal",
      cents: next?.amountCents ?? 0,
      context: next
        ? `${next.subscription.name}, ${renewalWhen(next.date, today)}`
        : "Nothing renewing",
    },
    {
      key: "trials",
      label: "Trials ending",
      cents: trials.reduce((sum, t) => sum + monthlyCostCents(t.subscription), 0),
      context: trials.length
        ? `A month once ${trials[0].subscription.name} ends ${inDays(trials[0].daysLeft)}${
            trials.length > 1 ? ` (and ${count(trials.length - 1, "more", "more")})` : ""
          }`
        : "No trials in the next 30 days",
    },
    {
      key: "prices",
      label: "Price rises",
      cents: rises.reduce((sum, r) => sum + r.change.perYearCents, 0),
      context: rises.length
        ? `A year more, ${rises.map((r) => r.subscription.name).join(", ")}`
        : "None in the last 30 days",
    },
  ];
}
