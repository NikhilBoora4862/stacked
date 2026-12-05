import type { ExtraPayment, PaymentStatusOverride, Plan } from "./types";

/*
 * Optimistic updates. A change the user makes (mark paid, add a plan,
 * delete one, or an Undo of any of them) is shown at once as a pending
 * change laid over what IndexedDB last returned; the write follows. If the
 * write fails the pending change is dropped, which is the rollback. If it
 * succeeds the change stays until the live query has caught up (see
 * isReflected), so nothing flickers back in between. Pure.
 */

/** What the plan hooks read from IndexedDB, before payments are derived. */
export interface RawPlanData {
  /** Newest first, like the plans list. */
  plans: Plan[];
  overrides: PaymentStatusOverride[];
  extras: ExtraPayment[];
}

export type PendingChange =
  /** One installment's stored status; null clears it (back to upcoming). */
  | { kind: "status"; planId: string; index: number; override: PaymentStatusOverride | null }
  /** A plan and everything stored against it, gone. */
  | { kind: "remove-plan"; planId: string }
  /** A plan written whole: a new plan (no overrides or extras) or an Undo of a delete. */
  | {
      kind: "put-plan";
      plan: Plan;
      overrides: PaymentStatusOverride[];
      extras: ExtraPayment[];
    };

const newestFirst = (a: Plan, b: Plan) =>
  a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0;

/** `raw` with every pending change applied, in the order they were made. */
export function applyPending(raw: RawPlanData, pending: readonly PendingChange[]): RawPlanData {
  if (pending.length === 0) return raw;
  let { plans, overrides, extras } = raw;
  for (const change of pending) {
    switch (change.kind) {
      case "status": {
        const { planId, index, override } = change;
        if (!plans.some((p) => p.id === planId)) break;
        overrides = overrides.filter((o) => !(o.planId === planId && o.index === index));
        if (override) overrides = [...overrides, override];
        break;
      }
      case "remove-plan": {
        const { planId } = change;
        plans = plans.filter((p) => p.id !== planId);
        overrides = overrides.filter((o) => o.planId !== planId);
        extras = extras.filter((e) => e.planId !== planId);
        break;
      }
      case "put-plan": {
        const id = change.plan.id;
        plans = [...plans.filter((p) => p.id !== id), change.plan].sort(newestFirst);
        overrides = [...overrides.filter((o) => o.planId !== id), ...change.overrides];
        extras = [...extras.filter((e) => e.planId !== id), ...change.extras];
        break;
      }
    }
  }
  return { plans, overrides, extras };
}

const sameOverride = (a: PaymentStatusOverride | undefined, b: PaymentStatusOverride | null) =>
  a === undefined
    ? b === null
    : b !== null && a.status === b.status && (a.paidAt ?? null) === (b.paidAt ?? null);

/**
 * Whether `raw` (fresh from IndexedDB) already shows `change`, so a pending
 * change whose write succeeded can be let go without anything moving.
 * `scope` is the one plan `raw` was read for (a plan's page), or null for
 * every plan: a page for one plan can't vouch for another plan's removal.
 */
export function isReflected(
  change: PendingChange,
  raw: RawPlanData,
  scope: string | null = null,
): boolean {
  switch (change.kind) {
    case "status": {
      if (!raw.plans.some((p) => p.id === change.planId)) return false;
      const stored = raw.overrides.find(
        (o) => o.planId === change.planId && o.index === change.index,
      );
      return sameOverride(stored, change.override);
    }
    case "remove-plan":
      if (scope !== null && scope !== change.planId) return false;
      return !raw.plans.some((p) => p.id === change.planId);
    case "put-plan":
      return raw.plans.some((p) => p.id === change.plan.id);
  }
}

/** The override a status write stores (lib/repo.ts setPaymentStatus), or null for upcoming. */
export function overrideFor(
  planId: string,
  index: number,
  status: "paid" | "missed" | "upcoming",
  today: string,
): PaymentStatusOverride | null {
  if (status === "upcoming") return null;
  return status === "paid" ? { planId, index, status, paidAt: today } : { planId, index, status };
}
