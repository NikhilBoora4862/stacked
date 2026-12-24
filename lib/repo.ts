import type { IndexableType, Table } from "dexie";
import type { BackupData } from "./backup";
import { keepsBills, keepsDebts, keepsDismissals, keepsSubscriptions, keepsTransactions } from "./backup-keep";
import { normalizeSubscription } from "./stored-subscription";
import { getDb, PAY_SCHEDULE_ID, type StackedDB } from "./db";
import { todayISO } from "./format";
import type {
  Bill,
  Debt,
  ExtraPayment,
  ImportedTransaction,
  PaymentStatus,
  PaymentStatusOverride,
  PaySchedule,
  Plan,
  StoredTransaction,
  Subscription,
  WatchdogDismissal,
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

/** Adds a loan or card, or replaces it (an edit, an extra payment, Undo). */
export async function putDebt(debt: Debt, db: StackedDB = getDb()) {
  await db.debts.put(debt);
}

export async function getDebt(id: string, db: StackedDB = getDb()): Promise<Debt | undefined> {
  return db.debts.get(id);
}

export async function deleteDebt(id: string, db: StackedDB = getDb()) {
  await db.debts.delete(id);
}

export async function putBill(bill: Bill, db: StackedDB = getDb()) {
  await db.bills.put(bill);
}

export async function getBill(id: string, db: StackedDB = getDb()): Promise<Bill | undefined> {
  return db.bills.get(id);
}

export async function deleteBill(id: string, db: StackedDB = getDb()) {
  await db.bills.delete(id);
}

/** Everything the user has stored, for export. */
export async function readAllData(
  db: StackedDB = getDb(),
): Promise<BackupData> {
  const [plans, paymentStatuses, extraPayments, stored, storedSubscriptions, transactions, watchdogDismissals, debts, bills] =
    await Promise.all([
      db.plans.orderBy("createdAt").toArray(),
      db.paymentStatuses.toArray(),
      db.extraPayments.orderBy("id").toArray(),
      db.paySchedule.get(PAY_SCHEDULE_ID),
      db.subscriptions.orderBy("createdAt").toArray(),
      db.transactions.orderBy("date").toArray(),
      db.watchdogDismissals.orderBy("id").toArray(),
      db.debts.orderBy("createdAt").toArray(),
      db.bills.orderBy("createdAt").toArray(),
    ]);
  const paySchedule = stored
    ? {
        frequency: stored.frequency,
        nextPayDate: stored.nextPayDate,
        netPayCents: stored.netPayCents,
      }
    : null;
  const subscriptions = storedSubscriptions.map(normalizeSubscription);
  return {
    plans,
    paymentStatuses,
    extraPayments,
    paySchedule,
    subscriptions,
    transactions,
    watchdogDismissals,
    debts,
    bills,
  };
}

/**
 * Replaces all plans, statuses, extra payments, the pay schedule,
 * subscriptions, imported transactions, dismissed findings, loans and
 * bills in one transaction: on any failure nothing changes. A backup made
 * before one of these existed (no such section at all) leaves those
 * stored here as they are; an empty list clears them.
 *
 * Returns its Undo.
 */
export async function replaceAllData(
  data: BackupData,
  db: StackedDB = getDb(),
): Promise<() => Promise<void>> {
  const tables: Table[] = [
    db.plans,
    db.paymentStatuses,
    db.extraPayments,
    db.paySchedule,
    db.subscriptions,
    db.transactions,
    db.watchdogDismissals,
    db.debts,
    db.bills,
  ];
  const read = () => Promise.all(tables.map(rowsByKey));
  const [before, after] = await db.transaction("rw", tables, async () => {
    const before = await read();
    await Promise.all([
      db.plans.clear(),
      db.paymentStatuses.clear(),
      db.extraPayments.clear(),
      db.paySchedule.clear(),
      keepsSubscriptions(data) ? undefined : db.subscriptions.clear(),
      keepsTransactions(data) ? undefined : db.transactions.clear(),
      keepsDismissals(data) ? undefined : db.watchdogDismissals.clear(),
      keepsDebts(data) ? undefined : db.debts.clear(),
      keepsBills(data) ? undefined : db.bills.clear(),
    ]);
    await db.plans.bulkAdd(data.plans);
    await db.paymentStatuses.bulkAdd(data.paymentStatuses);
    await db.extraPayments.bulkAdd(data.extraPayments ?? []);
    if (data.paySchedule) await savePaySchedule(data.paySchedule, db);
    if (data.subscriptions) await db.subscriptions.bulkAdd(data.subscriptions);
    if (data.transactions) await db.transactions.bulkAdd(data.transactions);
    if (data.watchdogDismissals) await db.watchdogDismissals.bulkAdd(data.watchdogDismissals);
    if (data.debts) await db.debts.bulkAdd(data.debts);
    if (data.bills) await db.bills.bulkAdd(data.bills);
    return [before, await read()];
  });

  /*
   * Puts back what this changed, and only that. On a device that syncs, the
   * others' changes keep arriving, often because of the import itself.
   * Clearing everything again would delete those, here and then everywhere.
   */
  return () =>
    db.transaction("rw", tables, async () => {
      const now = await read();
      for (const [i, table] of tables.entries()) {
        const names = [...new Set([...before[i].keys(), ...after[i].keys()])].filter(
          (name) => textOf(now[i].get(name)) === textOf(after[i].get(name)),
        );
        await table.bulkDelete(
          names.flatMap((name) => (before[i].has(name) ? [] : [after[i].get(name)!.key])),
        );
        await table.bulkPut(names.flatMap((name) => before[i].get(name)?.row ?? []));
        if (table !== db.plans) continue;
        // A payment marked since on a plan that's gone again goes with it.
        // Plans come first, so what was here before is still put back.
        const left = new Set(await db.plans.toCollection().primaryKeys());
        const gone = data.plans.map((p) => p.id).filter((id) => !left.has(id));
        await db.paymentStatuses.where("planId").anyOf(gone).delete();
        await db.extraPayments.where("planId").anyOf(gone).delete();
      }
    });
}

type Rows = Map<string, { key: IndexableType; row: object }>;

/** Everything in a table, by its key. */
async function rowsByKey(table: Table): Promise<Rows> {
  const [keys, rows] = await Promise.all([table.toCollection().primaryKeys(), table.toArray()]);
  return new Map(keys.map((key, i) => [JSON.stringify(key), { key, row: rows[i] }]));
}

const textOf = (found: { row: object } | undefined) => JSON.stringify(found?.row);

// ---------------------------------------------------------------------------
// Imported statements
// ---------------------------------------------------------------------------

export interface ImportOutcome {
  /** Rows new to this device. */
  added: number;
  /** Rows already stored from an earlier import (or twice in this one). */
  alreadyHad: number;
}

/**
 * Stores imported rows, skipping any already stored: a row's id is a hash
 * of the row, so importing the same file again adds nothing.
 */
export async function addTransactions(
  rows: ImportedTransaction[],
  importedAt: string,
  db: StackedDB = getDb(),
): Promise<ImportOutcome> {
  const unique = [...new Map(rows.map((r) => [r.id, r])).values()];
  return db.transaction("rw", db.transactions, async () => {
    const existing = await db.transactions.bulkGet(unique.map((r) => r.id));
    const fresh: StoredTransaction[] = unique
      .filter((_, i) => !existing[i])
      .map((r) => ({ ...r, importedAt }));
    await db.transactions.bulkAdd(fresh);
    return { added: fresh.length, alreadyHad: rows.length - fresh.length };
  });
}

export async function readTransactions(db: StackedDB = getDb()): Promise<StoredTransaction[]> {
  return db.transactions.orderBy("date").toArray();
}

/**
 * Deletes every imported transaction and returns them, for Undo. Dismissed
 * findings stay: a finding called normal stays that way if the same
 * statement is imported again.
 */
export async function deleteImportedTransactions(db: StackedDB = getDb()): Promise<StoredTransaction[]> {
  return db.transaction("rw", db.transactions, async () => {
    const all = await db.transactions.toArray();
    await db.transactions.clear();
    return all;
  });
}

/** Undo for deleteImportedTransactions: puts the rows back exactly. */
export async function restoreTransactions(rows: StoredTransaction[], db: StackedDB = getDb()) {
  await db.transactions.bulkPut(rows);
}

/** "This is normal": the finding never shows again. */
export async function dismissFinding(id: string, dismissedAt: string, db: StackedDB = getDb()) {
  const row: WatchdogDismissal = { id, dismissedAt };
  await db.watchdogDismissals.put(row);
}

/** Undo for dismissFinding. */
export async function undismissFinding(id: string, db: StackedDB = getDb()) {
  await db.watchdogDismissals.delete(id);
}
