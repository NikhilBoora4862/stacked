import type { BackupData } from "./backup";
import { getDb, PAY_SCHEDULE_ID, type StackedDB } from "./db";
import { todayISO } from "./format";
import type { PaymentStatus, PaySchedule, Plan } from "./types";

/*
 * All writes go through here. Each function takes an optional db so tests can
 * use an isolated fake-indexeddb instance; by default it's getDb(), the real
 * or the demo database depending on mode.
 */

export async function addPlan(plan: Plan, db: StackedDB = getDb()) {
  await db.plans.add(plan);
}

export async function updatePlan(
  plan: Plan,
  { clearStatuses }: { clearStatuses: boolean },
  db: StackedDB = getDb(),
) {
  await db.transaction("rw", db.plans, db.paymentStatuses, async () => {
    await db.plans.put(plan);
    if (clearStatuses) {
      await db.paymentStatuses.where("planId").equals(plan.id).delete();
    }
  });
}

/** Deletes the plan and all its status overrides atomically. */
export async function deletePlan(id: string, db: StackedDB = getDb()) {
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
  db: StackedDB = getDb(),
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
  db: StackedDB = getDb(),
) {
  const { frequency, nextPayDate, netPayCents } = schedule;
  await db.paySchedule.put({
    id: PAY_SCHEDULE_ID,
    frequency,
    nextPayDate,
    netPayCents,
  });
}

/** Everything the user has stored, for export. */
export async function readAllData(
  db: StackedDB = getDb(),
): Promise<BackupData> {
  const [plans, paymentStatuses, stored] = await Promise.all([
    db.plans.orderBy("createdAt").toArray(),
    db.paymentStatuses.toArray(),
    db.paySchedule.get(PAY_SCHEDULE_ID),
  ]);
  const paySchedule = stored
    ? {
        frequency: stored.frequency,
        nextPayDate: stored.nextPayDate,
        netPayCents: stored.netPayCents,
      }
    : null;
  return { plans, paymentStatuses, paySchedule };
}

/**
 * Replaces all plans, statuses and the pay schedule in one transaction: on
 * any failure nothing changes.
 */
export async function replaceAllData(
  data: BackupData,
  db: StackedDB = getDb(),
) {
  await db.transaction(
    "rw",
    db.plans,
    db.paymentStatuses,
    db.paySchedule,
    async () => {
      await Promise.all([
        db.plans.clear(),
        db.paymentStatuses.clear(),
        db.paySchedule.clear(),
      ]);
      await db.plans.bulkAdd(data.plans);
      await db.paymentStatuses.bulkAdd(data.paymentStatuses);
      if (data.paySchedule) await savePaySchedule(data.paySchedule, db);
    },
  );
}
