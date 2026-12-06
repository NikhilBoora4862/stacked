"use client";

import { showUndoToast } from "@/components/toast";
import { deleteSubscription, getSubscription, putSubscription } from "@/lib/repo";
import {
  withCancelled,
  withPriceChange,
  withTrialCancelled,
  withTrialKept,
} from "@/lib/subscriptions";
import type { ISODate, Subscription } from "@/lib/types";

/*
 * Every change to a subscription that isn't a plain save, each with an Undo
 * toast that puts the record back exactly as it was. A failed write throws
 * before any toast.
 */

async function changeWithUndo(
  id: string,
  change: (sub: Subscription) => Subscription,
  title: (sub: Subscription) => string,
) {
  const before = await getSubscription(id);
  if (!before) return;
  await putSubscription(change(before));
  showUndoToast(title(before), () => putSubscription(before));
}

export function cancelSubscriptionWithUndo(id: string) {
  return changeWithUndo(id, withCancelled, (s) => `${s.name} marked cancelled`);
}

export function resumeSubscriptionWithUndo(id: string) {
  return changeWithUndo(
    id,
    (s) => ({ ...s, status: "active" }),
    (s) => `${s.name} marked active`,
  );
}

/** "Did you cancel …?" Kept it: a regular subscription from the trial's end. */
export function keepTrialWithUndo(id: string) {
  return changeWithUndo(id, withTrialKept, (s) => `${s.name} kept`);
}

/** "Did you cancel …?" Cancelled: marked cancelled, costing nothing. */
export function cancelTrialWithUndo(id: string) {
  return changeWithUndo(id, withTrialCancelled, (s) => `${s.name} marked cancelled`);
}

export function logPriceChangeWithUndo(id: string, priceCents: number, date: ISODate) {
  return changeWithUndo(
    id,
    (s) => withPriceChange(s, priceCents, date),
    (s) => `New price logged for ${s.name}`,
  );
}

/** An edit from the form; Undo puts the old version back. */
export async function updateSubscriptionWithUndo(next: Subscription) {
  const before = await getSubscription(next.id);
  await putSubscription(next);
  if (before) showUndoToast(`${next.name} saved`, () => putSubscription(before));
}

export async function deleteSubscriptionWithUndo(id: string) {
  const before = await getSubscription(id);
  await deleteSubscription(id);
  if (before) showUndoToast(`${before.name} deleted`, () => putSubscription(before));
}
