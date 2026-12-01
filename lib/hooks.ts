"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { getDb, PAY_SCHEDULE_ID } from "./db";
import { paymentsForPlan } from "./plan-payments";
import type {
  Payment,
  PaymentStatusOverride,
  PaySchedule,
  Plan,
} from "./types";

/*
 * Reactive reads from IndexedDB. Thin wrappers: all math lives in lib/.
 * `undefined` means still loading.
 */

export interface PlanWithPayments {
  plan: Plan;
  payments: Payment[];
  overrides: PaymentStatusOverride[];
}

export function usePlans(): PlanWithPayments[] | undefined {
  return useLiveQuery(async () => {
    const db = getDb();
    const [plans, overrides] = await Promise.all([
      db.plans.orderBy("createdAt").reverse().toArray(),
      db.paymentStatuses.toArray(),
    ]);
    return plans.map((plan) => {
      const own = overrides.filter((o) => o.planId === plan.id);
      return { plan, overrides: own, payments: paymentsForPlan(plan, own) };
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
    const overrides = await db.paymentStatuses
      .where("planId")
      .equals(id)
      .toArray();
    return { plan, overrides, payments: paymentsForPlan(plan, overrides) };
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
