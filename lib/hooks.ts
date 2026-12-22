"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { getDb, PAY_SCHEDULE_ID } from "./db";
import { applyPending, type RawPlanData } from "./optimistic";
import { pendingChanges, prunePending, subscribePending } from "./optimistic-store";
import { paymentsForPlan } from "./plan-payments";
import { normalizeSubscription } from "./stored-subscription";
import type {
  Bill,
  Debt,
  ExtraPayment,
  Payment,
  PaymentStatusOverride,
  PaySchedule,
  Plan,
  StoredTransaction,
  Subscription,
} from "./types";

/*
 * Reactive reads from IndexedDB. Thin wrappers: all math lives in lib/.
 * `undefined` means still loading.
 */

export interface PlanWithPayments {
  plan: Plan;
  payments: Payment[];
  overrides: PaymentStatusOverride[];
  extras: ExtraPayment[];
}

/** Every plan with its payments, newest first, as `raw` and the pending changes show them. */
function withPayments(raw: RawPlanData): PlanWithPayments[] {
  return raw.plans.map((plan) => {
    const overrides = raw.overrides.filter((o) => o.planId === plan.id);
    const extras = raw.extras.filter((e) => e.planId === plan.id);
    return { plan, overrides, extras, payments: paymentsForPlan(plan, overrides, extras) };
  });
}

/**
 * The pending changes (lib/optimistic.ts) laid over a fresh read, so a
 * change shows before its write lands. Each read also lets go of the
 * written changes it already shows.
 */
function useOptimistic(raw: RawPlanData | undefined, scope: string | null) {
  const pending = useSyncExternalStore(subscribePending, pendingChanges, pendingChanges);
  useEffect(() => {
    if (raw) prunePending(raw, scope);
  }, [raw, scope]);
  return useMemo(() => (raw ? applyPending(raw, pending) : undefined), [raw, pending]);
}

export function usePlans(): PlanWithPayments[] | undefined {
  const raw = useLiveQuery(async (): Promise<RawPlanData> => {
    const db = getDb();
    const [plans, overrides, extras] = await Promise.all([
      db.plans.orderBy("createdAt").reverse().toArray(),
      db.paymentStatuses.toArray(),
      db.extraPayments.toArray(),
    ]);
    return { plans, overrides, extras };
  });
  const shown = useOptimistic(raw, null);
  return useMemo(() => (shown ? withPayments(shown) : undefined), [shown]);
}

/** `null` = no plan with that id; `undefined` = loading. */
export function usePlan(id: string | null): PlanWithPayments | null | undefined {
  const raw = useLiveQuery(async (): Promise<RawPlanData> => {
    if (!id) return { plans: [], overrides: [], extras: [] };
    const db = getDb();
    const [plan, overrides, extras] = await Promise.all([
      db.plans.get(id),
      db.paymentStatuses.where("planId").equals(id).toArray(),
      db.extraPayments.where("planId").equals(id).toArray(),
    ]);
    return plan ? { plans: [plan], overrides, extras } : { plans: [], overrides: [], extras: [] };
  }, [id]);
  const shown = useOptimistic(raw, id);
  return useMemo(() => {
    if (!shown) return undefined;
    const plan = shown.plans.find((p) => p.id === id);
    return plan ? withPayments({ ...shown, plans: [plan] })[0] : null;
  }, [shown, id]);
}

/** `null` = no pay schedule saved yet; `undefined` = loading. */
export function usePaySchedule(): PaySchedule | null | undefined {
  return useLiveQuery(async () => {
    const stored = await getDb().paySchedule.get(PAY_SCHEDULE_ID);
    if (!stored) return null;
    const { frequency, nextPayDate, netPayCents } = stored;
    return { frequency, nextPayDate, netPayCents };
  });
}

/** Every subscription, oldest first; `undefined` = loading. */
export function useSubscriptions(): Subscription[] | undefined {
  return useLiveQuery(async () =>
    (await getDb().subscriptions.orderBy("createdAt").toArray()).map(normalizeSubscription),
  );
}

/** Every loan and card, oldest first; `undefined` = loading. */
export function useDebts(): Debt[] | undefined {
  return useLiveQuery(() => getDb().debts.orderBy("createdAt").toArray());
}

/** `null` = no loan or card with that id; `undefined` = loading. */
export function useDebt(id: string | null): Debt | null | undefined {
  return useLiveQuery(async () => (id ? ((await getDb().debts.get(id)) ?? null) : null), [id]);
}

/** Every bill, oldest first; `undefined` = loading. */
export function useBills(): Bill[] | undefined {
  return useLiveQuery(() => getDb().bills.orderBy("createdAt").toArray());
}

/** How many statement rows are stored; `undefined` = loading. */
export function useTransactionCount(): number | undefined {
  return useLiveQuery(() => getDb().transactions.count());
}

/** Every imported statement row, oldest first; `undefined` = loading. */
export function useTransactions(): StoredTransaction[] | undefined {
  return useLiveQuery(() => getDb().transactions.orderBy("date").toArray());
}

/** The ids of findings marked "This is normal"; `undefined` = loading. */
export function useDismissedIds(): string[] | undefined {
  return useLiveQuery(async () => (await getDb().watchdogDismissals.toArray()).map((d) => d.id));
}
