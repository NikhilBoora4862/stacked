"use client";

import {
  deletePlan,
  getPaymentStatus,
  replaceAllData,
  restorePaymentStatus,
  restorePlan,
  setPaymentStatus,
  snapshotPlan,
  updatePlan,
} from "@/lib/repo";
import type { BackupData } from "@/lib/backup";
import { paymentsForPlan, payoff, payoffTimeliness } from "@/lib/plan-payments";
import type { PaymentStatus, Plan } from "@/lib/types";
import { showUndoToast } from "./toast";

/*
 * Every status change and destructive action, each paired with its Undo.
 * Each reads what it's about to change, makes the change, then shows a toast
 * whose Undo puts it back exactly. A failed write throws before any toast.
 */

const STATUS_TOAST: Record<PaymentStatus, string> = {
  paid: "Payment marked paid",
  missed: "Payment marked missed",
  upcoming: "Payment marked not paid",
};

export async function changePaymentStatus(
  planId: string,
  index: number,
  status: PaymentStatus,
) {
  const previous = await getPaymentStatus(planId, index);
  await setPaymentStatus(planId, index, status);
  showUndoToast(await statusToastTitle(planId, status), () =>
    restorePaymentStatus(planId, index, previous),
  );
}

/** "Payment marked paid", or for the last one "Zara paid off, all on time". */
async function statusToastTitle(planId: string, status: PaymentStatus) {
  if (status !== "paid") return STATUS_TOAST[status];
  const snapshot = await snapshotPlan(planId);
  const done = snapshot
    ? payoff(paymentsForPlan(snapshot.plan, snapshot.overrides))
    : null;
  if (!snapshot || !done) return STATUS_TOAST.paid;
  return `${snapshot.plan.merchant} paid off, ${payoffTimeliness(done).toLowerCase()}`;
}

export async function deletePlanWithUndo(id: string) {
  const snapshot = await snapshotPlan(id);
  await deletePlan(id);
  if (snapshot) {
    showUndoToast(`${snapshot.plan.merchant} deleted`, () =>
      restorePlan(snapshot),
    );
  }
}

/** An edit that clears stored statuses (the installment count changed). */
export async function updatePlanWithUndo(
  next: Plan,
  { clearStatuses }: { clearStatuses: boolean },
) {
  const snapshot = clearStatuses ? await snapshotPlan(next.id) : undefined;
  await updatePlan(next, { clearStatuses });
  if (snapshot && snapshot.overrides.length > 0) {
    showUndoToast("Payment history cleared", () => restorePlan(snapshot));
  }
}

/** Replaces everything with an import; Undo puts `current` back. */
export async function importWithUndo(data: BackupData, current: BackupData) {
  await replaceAllData(data);
  showUndoToast("Backup imported", () => replaceAllData(current));
}
