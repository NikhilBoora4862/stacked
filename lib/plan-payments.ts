import { generatePayments } from "./schedule";
import type { Payment, PaymentStatusOverride, Plan } from "./types";

/*
 * Merges stored statuses into freshly generated payments. Pure: the stored
 * data is only plans + overrides, so the schedule can never drift.
 */

/** Payments with status/paidAt merged in by installment index. */
export function applyStatuses(
  payments: Payment[],
  overrides: PaymentStatusOverride[],
): Payment[] {
  const byIndex = new Map(overrides.map((o) => [o.index, o]));
  return payments.map((payment, index) => {
    const override = byIndex.get(index);
    if (!override) return payment;
    const merged: Payment = { ...payment, status: override.status };
    if (override.status === "paid" && override.paidAt) {
      merged.paidAt = override.paidAt;
    }
    return merged;
  });
}

export function paymentsForPlan(
  plan: Plan,
  overrides: PaymentStatusOverride[],
): Payment[] {
  return applyStatuses(
    generatePayments(plan),
    overrides.filter((o) => o.planId === plan.id),
  );
}

export interface EditImpact {
  /** Keep stored statuses (matched by index) after saving. */
  keepStatuses: boolean;
  /** Ask the user before saving, because statuses would be lost. */
  needsConfirm: boolean;
  /** How many stored statuses would be cleared. */
  clearedCount: number;
}

/**
 * Same installment count → statuses stay, matched by index (even if the
 * amount, dates, or plan type changed). Different count → statuses are
 * cleared, and the user must confirm if there were any.
 */
export function editImpact(
  oldPlan: Plan,
  newPlan: Plan,
  overrideCount: number,
): EditImpact {
  if (oldPlan.installmentCount === newPlan.installmentCount) {
    return { keepStatuses: true, needsConfirm: false, clearedCount: 0 };
  }
  return {
    keepStatuses: false,
    needsConfirm: overrideCount > 0,
    clearedCount: overrideCount,
  };
}

/** Summary numbers for a plan card. */
export interface PlanSummary {
  paidCount: number;
  totalCount: number;
  remainingCents: number;
  totalCents: number;
  nextPayment?: Payment;
}

export function summarizePlan(payments: Payment[]): PlanSummary {
  const unpaid = payments.filter((p) => p.status !== "paid");
  return {
    paidCount: payments.length - unpaid.length,
    totalCount: payments.length,
    remainingCents: unpaid.reduce((s, p) => s + p.amountCents, 0),
    totalCents: payments.reduce((s, p) => s + p.amountCents, 0),
    // Generated payments are already in date order.
    nextPayment: unpaid[0],
  };
}

/** Derived, never stored: an upcoming payment whose due date has passed. */
export function isOverdue(payment: Payment, today: string): boolean {
  return payment.status === "upcoming" && payment.dueDate < today;
}
