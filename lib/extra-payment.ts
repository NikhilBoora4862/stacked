import { formatCents } from "./format";
import type { ExtraAllocation, ExtraPayment, ISODate, Payment } from "./types";

/*
 * Extra payments. Pure, integer cents throughout.
 *
 * Extra money comes off the last unpaid payment first, then works backward;
 * a payment that reaches $0 is covered. The schedule is never rewritten:
 * applyExtras derives the remaining payments from the scheduled ones (with
 * their statuses) minus each extra payment's allocations.
 */

const isOpen = (p: Payment) => p.status !== "paid" && p.amountCents > 0;

/** What's still owed on a plan: every unpaid payment, after extras. */
export function remainingCents(payments: Payment[]): number {
  return payments.filter(isOpen).reduce((s, p) => s + p.amountCents, 0);
}

export type ExtraValidation =
  | { ok: true; cents: number; payoff: boolean }
  | { ok: false; reason: "zero" | "over"; message: string };

export const EXTRA_ZERO_MESSAGE = "Enter an amount above $0.00.";
export const EXTRA_OVER_MESSAGE =
  "That's more than what's left. Use Pay off in full.";

/** An amount (null = not a valid number) against what's left to pay. */
export function validateExtra(
  cents: number | null,
  remaining: number,
): ExtraValidation {
  if (cents === null || !Number.isSafeInteger(cents) || cents <= 0) {
    return { ok: false, reason: "zero", message: EXTRA_ZERO_MESSAGE };
  }
  if (cents > remaining) {
    return { ok: false, reason: "over", message: EXTRA_OVER_MESSAGE };
  }
  return { ok: true, cents, payoff: cents === remaining };
}

/**
 * How `extraCents` splits across `payments` (already derived: statuses and
 * earlier extras applied): the last unpaid payment first, then backward.
 * Throws when the amount isn't valid, so nothing invalid is ever stored.
 */
export function allocateExtra(
  payments: Payment[],
  extraCents: number,
): ExtraAllocation[] {
  const check = validateExtra(extraCents, remainingCents(payments));
  if (!check.ok) throw new Error(check.message);
  const allocations: ExtraAllocation[] = [];
  let left = extraCents;
  for (let index = payments.length - 1; index >= 0 && left > 0; index--) {
    const p = payments[index];
    if (!isOpen(p)) continue;
    const cents = Math.min(left, p.amountCents);
    allocations.push({ index, cents });
    left -= cents;
  }
  return allocations;
}

/**
 * Payments after extras: each allocation comes off its installment (never
 * below $0). One that reaches $0 is covered: paid on the extra payment's
 * date. A payment marked paid by hand keeps that status and shows what was
 * left of it.
 */
export function applyExtras(
  payments: Payment[],
  extras: ExtraPayment[],
): Payment[] {
  if (extras.length === 0) return payments;
  const ordered = [...extras].sort((a, b) =>
    a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0,
  );
  const result = payments.map((p) => ({ ...p }));
  for (const extra of ordered) {
    for (const { index, cents } of extra.allocations) {
      const p = result[index];
      if (!p || cents <= 0) continue;
      p.scheduledCents ??= p.amountCents;
      p.amountCents = Math.max(0, p.amountCents - cents);
      if (p.amountCents === 0 && p.status !== "paid") {
        p.status = "paid";
        p.paidAt = extra.date;
        p.coveredByExtra = true;
      }
    }
  }
  return result;
}

/** One remaining payment in the live preview. */
export interface PreviewRow {
  index: number;
  dueDate: ISODate;
  /** Before this extra payment. */
  beforeCents: number;
  /** After it. */
  afterCents: number;
  covered: boolean;
}

export interface ExtraPreview {
  rows: PreviewRow[];
  /** Left to pay after this. */
  leftAfterCents: number;
  /** Payments still to make after this. */
  paymentsLeft: number;
  /** The final payment still to make, after this; null when paid off. */
  lastPayment: { amountCents: number; dueDate: ISODate } | null;
  /** When the plan finishes: the last remaining payment's due date. */
  finishes: ISODate | null;
}

/**
 * What `extraCents` would do, before anything saves. An invalid or empty
 * amount previews as $0 (nothing changes); an amount over the balance
 * previews as paying it off.
 */
export function previewExtra(
  payments: Payment[],
  extraCents: number,
): ExtraPreview {
  const remaining = remainingCents(payments);
  const cents = Math.max(0, Math.min(Number.isSafeInteger(extraCents) ? extraCents : 0, remaining));
  const after = new Map<number, number>();
  if (cents > 0) {
    for (const a of allocateExtra(payments, cents)) after.set(a.index, a.cents);
  }
  const rows: PreviewRow[] = [];
  payments.forEach((p, index) => {
    if (!isOpen(p)) return;
    const afterCents = p.amountCents - (after.get(index) ?? 0);
    rows.push({
      index,
      dueDate: p.dueDate,
      beforeCents: p.amountCents,
      afterCents,
      covered: afterCents === 0,
    });
  });
  const open = rows.filter((r) => !r.covered);
  const last = open.at(-1);
  return {
    rows,
    leftAfterCents: remaining - cents,
    paymentsLeft: open.length,
    lastPayment: last ? { amountCents: last.afterCents, dueDate: last.dueDate } : null,
    finishes: last?.dueDate ?? null,
  };
}

/** The Undo toast's words: "Extra payment of $25.00 applied" or "Plan paid off". */
export function extraToastTitle(cents: number, payoff: boolean): string {
  return payoff ? "Plan paid off" : `Extra payment of ${formatCents(cents)} applied`;
}

/** The quick chips: $10, $25, $50 (those under the balance), then Pay off. */
export function extraChips(remaining: number): { label: string; cents: number; payoff: boolean }[] {
  const fixed = [1000, 2500, 5000]
    .filter((c) => c < remaining)
    .map((cents) => ({ label: formatCents(cents).replace(".00", ""), cents, payoff: false }));
  return remaining > 0
    ? [...fixed, { label: `Pay off ${formatCents(remaining)}`, cents: remaining, payoff: true }]
    : [];
}

/** Extra money paid on a plan so far. */
export function extraPaidCents(extras: ExtraPayment[]): number {
  return extras.reduce((s, e) => s + e.amountCents, 0);
}
