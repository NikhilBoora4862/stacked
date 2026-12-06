import type { StoredSubscription, Subscription } from "./types";

/*
 * Subscriptions as they come out of IndexedDB or a backup file, saved by
 * this version or an older one, made into what the app uses. Its own small
 * module because every read goes through it (lib/hooks.ts, lib/repo.ts,
 * lib/backup.ts), and those shouldn't pull in the rest of
 * lib/subscriptions.ts.
 */

/**
 * A stored subscription as the app uses it. Nothing is rewritten on disk;
 * this runs on every read (IndexedDB and backup files), so data saved by
 * any version reads the same:
 * - no `isTrial` (saved before trials had a switch): not a trial;
 * - status "trial" with `trialEnd` (the old way): an active trial ending
 *   then, at its price;
 * - a trial missing its end or price after: the renewal date and price.
 * Not a trial: no trial fields. Running it twice changes nothing.
 */
export function normalizeSubscription(stored: StoredSubscription): Subscription {
  const {
    trialEnd,
    isTrial,
    trialEndsOn,
    priceAfterTrial,
    status,
    ...rest
  } = stored;
  if (status === "trial" || isTrial === true) {
    return {
      ...rest,
      status: status === "trial" ? "active" : status,
      isTrial: true,
      trialEndsOn: trialEndsOn ?? trialEnd ?? stored.nextRenewal,
      priceAfterTrial: priceAfterTrial ?? stored.priceCents,
    };
  }
  return { ...rest, status, isTrial: false };
}
