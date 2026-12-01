import { db as defaultDb, PAY_SCHEDULE_ID, type StackedDB } from "./db";
import { todayISO } from "./format";
import type { PaymentStatus, PaySchedule, Plan } from "./types";

/*
 * All writes go through here. Each function takes an optional db so tests can
 * use an isolated fake-indexeddb instance.
 */

export async function addPlan(plan: Plan, db: StackedDB = defaultDb) {
  await db.plans.add(plan);
}

export async function updatePlan(
  plan: Plan,
  { clearStatuses }: { clearStatuses: boolean },
  db: StackedDB = defaultDb,
) {
  await db.transaction("rw", db.plans, db.paymentStatuses, async () => {
    await db.plans.put(plan);
    if (clearStatuses) {
      await db.paymentStatuses.where("planId").equals(plan.id).delete();
    }
  });
}

/** Deletes the plan and all its status overrides atomically. */
export async function deletePlan(id: string, db: StackedDB = defaultDb) {
  await db.transaction("rw", db.plans, db.paymentStatuses, async () => {
    await db.paymentStatuses.where("planId").equals(id).delete();
    await db.plans.delete(id);
  });
}

/** "upcoming" removes the override; "paid" stamps today's date. */
export async function setPaymentStatus(
  planId: string,
  index: number,
  status: PaymentStatus,
  db: StackedDB = defaultDb,
  today: string = todayISO(),
) {
  if (status === "upcoming") {
    await db.paymentStatuses.delete([planId, index]);
  } else if (status === "paid") {
    await db.paymentStatuses.put({ planId, index, status, paidAt: today });
  } else {
    await db.paymentStatuses.put({ planId, index, status });
  }
}

/** Saves the one pay schedule, replacing any earlier one. */
export async function savePaySchedule(
  schedule: PaySchedule,
  db: StackedDB = defaultDb,
) {
  const { frequency, nextPayDate, netPayCents } = schedule;
  await db.paySchedule.put({
    id: PAY_SCHEDULE_ID,
    frequency,
    nextPayDate,
    netPayCents,
  });
}
