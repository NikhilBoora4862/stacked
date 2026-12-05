"use client";

import {
  addExtraPayment,
  addPlan,
  deleteExtraPayment,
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
import { todayISO } from "@/lib/format";
import { overrideFor } from "@/lib/optimistic";
import { withPending } from "@/lib/optimistic-store";
import { paymentsForPlan, payoff, payoffTimeliness } from "@/lib/plan-payments";
import { allocateExtra, extraToastTitle, remainingCents } from "@/lib/extra-payment";
import type { ISODate, Payment, PaymentStatus, Plan } from "@/lib/types";
import { showUndoToast } from "./toast";

/*
 * Every status change and destructive action, each paired with its Undo.
 * Each reads what it's about to change, makes the change, then shows a toast
 * whose Undo puts it back exactly. A failed write throws before any toast.
 *
 * Optimistic: marking a payment, adding or deleting a plan, and each Undo
 * show on screen before the write lands (lib/optimistic-store.ts). A failed
 * write rolls the screen back and still throws, so the caller says so.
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
  const change = { kind: "status", planId, index, override: overrideFor(planId, index, status, todayISO()) } as const;
  const previous = await withPending(change, async () => {
    const before = await getPaymentStatus(planId, index);
    await setPaymentStatus(planId, index, status);
    return before;
  });
  showUndoToast(await statusToastTitle(planId, status), () =>
    withPending({ kind: "status", planId, index, override: previous ?? null }, () =>
      restorePaymentStatus(planId, index, previous),
    ),
  );
}

/** "Payment marked paid", or for the last one "Zara paid off, all on time". */
async function statusToastTitle(planId: string, status: PaymentStatus) {
  if (status !== "paid") return STATUS_TOAST[status];
  const snapshot = await snapshotPlan(planId);
  const done = snapshot
    ? payoff(paymentsForPlan(snapshot.plan, snapshot.overrides, snapshot.extras))
    : null;
  if (!snapshot || !done) return STATUS_TOAST.paid;
  return `${snapshot.plan.merchant} paid off, ${payoffTimeliness(done).toLowerCase()}`;
}

export async function deletePlanWithUndo(id: string) {
  const snapshot = await withPending({ kind: "remove-plan", planId: id }, async () => {
    const before = await snapshotPlan(id);
    await deletePlan(id);
    return before;
  });
  if (snapshot) {
    showUndoToast(`${snapshot.plan.merchant} deleted`, () =>
      withPending({ kind: "put-plan", ...snapshot }, () => restorePlan(snapshot)),
    );
  }
}

/** A new plan: in every list at once, then saved. */
export async function addPlanOptimistic(plan: Plan) {
  await withPending({ kind: "put-plan", plan, overrides: [], extras: [] }, () => addPlan(plan));
}

/** An edit that clears stored statuses (the installment count changed). */
export async function updatePlanWithUndo(
  next: Plan,
  { clearStatuses }: { clearStatuses: boolean },
) {
  const snapshot = clearStatuses ? await snapshotPlan(next.id) : undefined;
  await updatePlan(next, { clearStatuses });
  if (snapshot && snapshot.overrides.length + snapshot.extras.length > 0) {
    showUndoToast("Payment history cleared", () => restorePlan(snapshot));
  }
}

/** Replaces everything with an import; Undo puts `current` back. */
export async function importWithUndo(data: BackupData, current: BackupData) {
  await replaceAllData(data);
  showUndoToast("Backup imported", () => replaceAllData(current));
}

/**
 * Stores an extra payment against `payments` (the plan's current derived
 * schedule), split last-payment-first. Undo deletes the record, which puts
 * every payment back exactly as it was. Returns the toast title used.
 */
export async function applyExtraWithUndo(
  planId: string,
  payments: Payment[],
  cents: number,
  date: ISODate,
): Promise<string> {
  const allocations = allocateExtra(payments, cents);
  const id = crypto.randomUUID();
  await addExtraPayment({
    id,
    planId,
    kind: "extra",
    amountCents: cents,
    date,
    allocations,
    createdAt: new Date().toISOString(),
  });
  const title = extraToastTitle(cents, cents === remainingCents(payments));
  showUndoToast(title, () => deleteExtraPayment(id));
  return title;
}
