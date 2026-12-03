import type { BackupData } from "./backup";
import { getDb, PAY_SCHEDULE_ID, type StackedDB } from "./db";
import { todayISO } from "./format";
import type {
  PaymentStatus,
  PaymentStatusOverride,
  PaySchedule,
  Plan,
} from "./types";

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

/*
 * Undo. Every status change and destructive action reads what it is about to
 * change first, so a toast's Undo can put it back exactly.
 */

/** The stored status for one installment; undefined means "upcoming". */
export async function getPaymentStatus(
  planId: string,
  index: number,
  db: StackedDB = getDb(),
): Promise<PaymentStatusOverride | undefined> {
  return db.paymentStatuses.get([planId, index]);
}

/** Puts back a status read by getPaymentStatus (paidAt included). */
export async function restorePaymentStatus(
  planId: string,
  index: number,
  previous: PaymentStatusOverride | undefined,
  db: StackedDB = getDb(),
) {
  if (previous) await db.paymentStatuses.put(previous);
  else await db.paymentStatuses.delete([planId, index]);
}

/** A plan and its stored statuses, as they were. */
export interface PlanSnapshot {
  plan: Plan;
  overrides: PaymentStatusOverride[];
}

export async function snapshotPlan(
  id: string,
  db: StackedDB = getDb(),
): Promise<PlanSnapshot | undefined> {
  const plan = await db.plans.get(id);
  if (!plan) return undefined;
  const overrides = await db.paymentStatuses.where("planId").equals(id).toArray();
  return { plan, overrides };
}

/**
 * Puts a plan back exactly as snapshotted, in one transaction: after a delete
 * (it comes back) or an edit (the old version and its statuses return).
 */
export async function restorePlan(
  snapshot: PlanSnapshot,
  db: StackedDB = getDb(),
) {
  await db.transaction("rw", db.plans, db.paymentStatuses, async () => {
    await db.plans.put(snapshot.plan);
    await db.paymentStatuses.where("planId").equals(snapshot.plan.id).delete();
    await db.paymentStatuses.bulkPut(snapshot.overrides);
  });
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
