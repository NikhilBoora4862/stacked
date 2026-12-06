import type { BackupData } from "./backup";
import { keepsSubscriptions } from "./backup-keep";
import { normalizeSubscription } from "./stored-subscription";
import { getDb, PAY_SCHEDULE_ID, type StackedDB } from "./db";
import { todayISO } from "./format";
import type {
  ExtraPayment,
  PaymentStatus,
  PaymentStatusOverride,
  PaySchedule,
  Plan,
  Subscription,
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
  await db.transaction(
    "rw",
    db.plans,
    db.paymentStatuses,
    db.extraPayments,
    async () => {
      await db.plans.put(plan);
      if (clearStatuses) {
        // Both are matched by installment index, which no longer holds.
        await db.paymentStatuses.where("planId").equals(plan.id).delete();
        await db.extraPayments.where("planId").equals(plan.id).delete();
      }
    },
  );
}

/** Deletes the plan, its status overrides and extra payments atomically. */
export async function deletePlan(id: string, db: StackedDB = getDb()) {
  await db.transaction(
    "rw",
    db.plans,
    db.paymentStatuses,
    db.extraPayments,
    async () => {
      await db.paymentStatuses.where("planId").equals(id).delete();
      await db.extraPayments.where("planId").equals(id).delete();
      await db.plans.delete(id);
    },
  );
}

/** Stores an extra payment (see allocateExtra for how it's split). */
export async function addExtraPayment(
  extra: ExtraPayment,
  db: StackedDB = getDb(),
) {
  await db.extraPayments.add(extra);
}

/** Undo for an extra payment: the record goes, and the schedule with it. */
export async function deleteExtraPayment(id: string, db: StackedDB = getDb()) {
  await db.extraPayments.delete(id);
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
  extras: ExtraPayment[];
}

export async function snapshotPlan(
  id: string,
  db: StackedDB = getDb(),
): Promise<PlanSnapshot | undefined> {
  const plan = await db.plans.get(id);
  if (!plan) return undefined;
  const [overrides, extras] = await Promise.all([
    db.paymentStatuses.where("planId").equals(id).toArray(),
    db.extraPayments.where("planId").equals(id).toArray(),
  ]);
  return { plan, overrides, extras };
}

/**
 * Puts a plan back exactly as snapshotted, in one transaction: after a delete
 * (it comes back) or an edit (the old version and its statuses return).
 */
export async function restorePlan(
  snapshot: PlanSnapshot,
  db: StackedDB = getDb(),
) {
  await db.transaction(
    "rw",
    db.plans,
    db.paymentStatuses,
    db.extraPayments,
    async () => {
      const id = snapshot.plan.id;
      await db.plans.put(snapshot.plan);
      await db.paymentStatuses.where("planId").equals(id).delete();
      await db.paymentStatuses.bulkPut(snapshot.overrides);
      await db.extraPayments.where("planId").equals(id).delete();
      await db.extraPayments.bulkPut(snapshot.extras);
    },
  );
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

/** Adds a subscription, or replaces it (an edit, a price change, Undo). */
export async function putSubscription(
  subscription: Subscription,
  db: StackedDB = getDb(),
) {
  await db.subscriptions.put(subscription);
}

export async function getSubscription(
  id: string,
  db: StackedDB = getDb(),
): Promise<Subscription | undefined> {
  const stored = await db.subscriptions.get(id);
  return stored && normalizeSubscription(stored);
}

export async function deleteSubscription(id: string, db: StackedDB = getDb()) {
  await db.subscriptions.delete(id);
}

/** Everything the user has stored, for export. */
export async function readAllData(
  db: StackedDB = getDb(),
): Promise<BackupData> {
  const [plans, paymentStatuses, extraPayments, stored, storedSubscriptions] =
    await Promise.all([
      db.plans.orderBy("createdAt").toArray(),
      db.paymentStatuses.toArray(),
      db.extraPayments.orderBy("id").toArray(),
      db.paySchedule.get(PAY_SCHEDULE_ID),
      db.subscriptions.orderBy("createdAt").toArray(),
    ]);
  const paySchedule = stored
    ? {
        frequency: stored.frequency,
        nextPayDate: stored.nextPayDate,
        netPayCents: stored.netPayCents,
      }
    : null;
  const subscriptions = storedSubscriptions.map(normalizeSubscription);
  return { plans, paymentStatuses, extraPayments, paySchedule, subscriptions };
}

/**
 * Replaces all plans, statuses, extra payments, the pay schedule and
 * subscriptions in one transaction: on any failure nothing changes. A
 * backup made before subscriptions existed (no `subscriptions` at all)
 * leaves the stored subscriptions as they are; an empty list clears them.
 */
export async function replaceAllData(
  data: BackupData,
  db: StackedDB = getDb(),
) {
  await db.transaction(
    "rw",
    [
      db.plans,
      db.paymentStatuses,
      db.extraPayments,
      db.paySchedule,
      db.subscriptions,
    ],
    async () => {
      await Promise.all([
        db.plans.clear(),
        db.paymentStatuses.clear(),
        db.extraPayments.clear(),
        db.paySchedule.clear(),
        keepsSubscriptions(data) ? undefined : db.subscriptions.clear(),
      ]);
      await db.plans.bulkAdd(data.plans);
      await db.paymentStatuses.bulkAdd(data.paymentStatuses);
      await db.extraPayments.bulkAdd(data.extraPayments ?? []);
      if (data.paySchedule) await savePaySchedule(data.paySchedule, db);
      if (data.subscriptions) await db.subscriptions.bulkAdd(data.subscriptions);
    },
  );
}
