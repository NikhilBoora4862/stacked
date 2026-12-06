import { addDaysISO, formDateError } from "./dates";
import { centsToDollarInput, MAX_AMOUNT_CENTS, parseDollarsToCents } from "./plan-form";
import { priceChange, sortedHistory, type PriceChange } from "./subscriptions";
import type {
  BillingCycle,
  ISODate,
  Subscription,
  SubscriptionCategory,
  SubscriptionStatus,
} from "./types";

/*
 * The Add and Edit subscription form, and Log a price change: values as
 * typed, and validation into a Subscription. Pure, so it's tested without a
 * DOM; the components only render.
 */

export interface SubscriptionFormValues {
  name: string;
  /** Dollars as typed, "15.49". */
  price: string;
  cycle: BillingCycle;
  status: SubscriptionStatus;
  nextRenewal: ISODate;
  /** The Free trial switch. On, the price is the price after the trial. */
  isTrial: boolean;
  trialEndsOn: ISODate;
  category: SubscriptionCategory;
  notes: string;
}

export type SubscriptionFormField = keyof SubscriptionFormValues;
export type SubscriptionFormErrors = Partial<Record<SubscriptionFormField, string>>;

const MAX_NAME = 100;
const MAX_NOTES = 500;

/** A new subscription: monthly, active, renewing a month from today. */
export function defaultSubscriptionValues(today: ISODate): SubscriptionFormValues {
  return {
    name: "",
    price: "",
    cycle: "monthly",
    status: "active",
    nextRenewal: addDaysISO(today, 30),
    isTrial: false,
    trialEndsOn: addDaysISO(today, 7),
    category: "streaming",
    notes: "",
  };
}

export function subscriptionToFormValues(
  sub: Subscription,
  today: ISODate,
): SubscriptionFormValues {
  return {
    name: sub.name,
    price: centsToDollarInput(sub.priceCents),
    cycle: sub.cycle,
    status: sub.status,
    nextRenewal: sub.nextRenewal,
    isTrial: sub.isTrial,
    trialEndsOn: sub.trialEndsOn ?? addDaysISO(today, 7),
    category: sub.category,
    notes: sub.notes ?? "",
  };
}

export type SubscriptionFormResult =
  | { ok: true; subscription: Subscription }
  | { ok: false; errors: SubscriptionFormErrors };

/**
 * Checks the form and builds the subscription. `existing` is the one being
 * edited: an edited price corrects the current price (its last history
 * entry keeps its date); a real change in price goes through Log a price
 * change instead. A new subscription's history starts today.
 */
export function validateSubscriptionForm(
  values: SubscriptionFormValues,
  meta: { id: string; createdAt: string },
  today: ISODate,
  existing?: Subscription,
): SubscriptionFormResult {
  const errors: SubscriptionFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = "Enter a name, like Netflix.";
  else if (name.length > MAX_NAME) errors.name = `Keep the name under ${MAX_NAME} characters.`;

  const priceCents = parseDollarsToCents(values.price);
  if (priceCents === null || priceCents <= 0) errors.price = "Enter a price, like 15.49.";
  else if (priceCents > MAX_AMOUNT_CENTS) errors.price = "That price is too large.";

  // A free trial is always active: the switch hides Status.
  const trial = values.isTrial;
  const status: SubscriptionStatus = trial ? "active" : values.status;
  if (trial) {
    const e = formDateError(values.trialEndsOn, today, "Pick the day the trial ends.");
    if (e) errors.trialEndsOn = e;
  } else if (status !== "cancelled") {
    const e = formDateError(values.nextRenewal, today, "Pick the next renewal date.");
    if (e) errors.nextRenewal = e;
  }

  const notes = values.notes.trim();
  if (notes.length > MAX_NOTES) errors.notes = `Keep notes under ${MAX_NOTES} characters.`;

  if (Object.keys(errors).length > 0 || priceCents === null) {
    return { ok: false, errors };
  }

  const history = existing
    ? sortedHistory(existing.priceHistory)
    : [{ date: today, priceCents }];
  history[history.length - 1] = { ...history.at(-1)!, priceCents };

  // A trial's first charge is the day it ends. A cancelled one keeps the
  // date it had (nothing renews), or today for a new one.
  const nextRenewal = trial
    ? values.trialEndsOn
    : status === "cancelled"
      ? (existing?.nextRenewal ?? today)
      : values.nextRenewal;

  const subscription: Subscription = {
    id: meta.id,
    name,
    priceCents,
    cycle: values.cycle,
    nextRenewal,
    status,
    isTrial: trial,
    category: values.category,
    priceHistory: history,
    createdAt: meta.createdAt,
  };
  if (trial) {
    subscription.trialEndsOn = values.trialEndsOn;
    subscription.priceAfterTrial = priceCents;
  }
  if (notes) subscription.notes = notes;
  return { ok: true, subscription };
}

// ---------------------------------------------------------------------------
// Log a price change
// ---------------------------------------------------------------------------

export interface PriceChangeValues {
  /** Dollars as typed. */
  price: string;
  date: ISODate;
}

export type PriceChangeResult =
  | { ok: true; priceCents: number; date: ISODate; change: PriceChange }
  | { ok: false; errors: Partial<Record<keyof PriceChangeValues, string>> };

/**
 * A new price from `date` (today or earlier: a change that hasn't happened
 * yet isn't the price yet). It has to differ from the current price.
 */
export function validatePriceChange(
  values: PriceChangeValues,
  sub: Subscription,
  today: ISODate,
): PriceChangeResult {
  const errors: Partial<Record<keyof PriceChangeValues, string>> = {};
  const priceCents = parseDollarsToCents(values.price);
  if (priceCents === null || priceCents <= 0) errors.price = "Enter the new price, like 17.99.";
  else if (priceCents > MAX_AMOUNT_CENTS) errors.price = "That price is too large.";
  else if (priceCents === sub.priceCents) errors.price = "That's the price it has now.";

  const dateError = formDateError(values.date, today, "Pick the day the new price started.");
  if (dateError) errors.date = dateError;
  else if (values.date > today) errors.date = "Pick today or an earlier day.";
  else if (values.date < sortedHistory(sub.priceHistory).at(-1)!.date) {
    errors.date = "Pick a day after the last price change.";
  }

  if (Object.keys(errors).length > 0 || priceCents === null) return { ok: false, errors };
  return {
    ok: true,
    priceCents,
    date: values.date,
    change: priceChange(sub.priceCents, priceCents, sub.cycle, values.date),
  };
}
