"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { getDb, PAY_SCHEDULE_ID } from "./db";
import { paymentsForPlan } from "./plan-payments";
import type {
  ExtraPayment,
  Payment,
  PaymentStatusOverride,
  PaySchedule,
  Plan,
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

export function usePlans(): PlanWithPayments[] | undefined {
  return useLiveQuery(async () => {
    const db = getDb();
    const [plans, overrides, allExtras] = await Promise.all([
      db.plans.orderBy("createdAt").reverse().toArray(),
      db.paymentStatuses.toArray(),
      db.extraPayments.toArray(),
    ]);
    return plans.map((plan) => {
      const own = overrides.filter((o) => o.planId === plan.id);
      const extras = allExtras.filter((e) => e.planId === plan.id);
      return {
        plan,
        overrides: own,
        extras,
        payments: paymentsForPlan(plan, own, extras),
      };
    });
  });
}

/** `null` = no plan with that id; `undefined` = loading. */
export function usePlan(id: string | null): PlanWithPayments | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null;
    const db = getDb();
    const plan = await db.plans.get(id);
    if (!plan) return null;
    const [overrides, extras] = await Promise.all([
      db.paymentStatuses.where("planId").equals(id).toArray(),
      db.extraPayments.where("planId").equals(id).toArray(),
    ]);
    return {
      plan,
      overrides,
      extras,
      payments: paymentsForPlan(plan, overrides, extras),
    };
  }, [id]);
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
  return useLiveQuery(() => getDb().subscriptions.orderBy("createdAt").toArray());
}
