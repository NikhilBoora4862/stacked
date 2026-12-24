import type Dexie from "dexie";
import type { IndexableType } from "dexie";
import {
  parseBill,
  parseDebt,
  parseExtra,
  parsePaySchedule,
  parsePlan,
  parseStatus,
  parseSubscription,
  type PlanSizes,
} from "./backup";
import { DEMO_DB_NAME, PAY_SCHEDULE_ID, type StackedDB } from "./db";
import { normalizeSubscription } from "./stored-subscription";
import type { ExtraPayment, PaymentStatusOverride, StoredSubscription } from "./types";

/*
 * What syncs, and how a row in the database becomes a record and back.
 *
 * What doesn't: transactions imported from statements and the findings marked
 * normal in them (they stay on the device that read the statement), and
 * sample data, which isn't in the same database.
 */

/** Plans first: a payment never reaches the server before its plan does. */
export const RECORD_TYPES = [
  "plan",
  "payment",
  "extra_payment",
  "pay_schedule",
  "subscription",
  "debt",
  "bill",
] as const;

export type RecordType = (typeof RECORD_TYPES)[number];

/** One record, from this device or another. */
export interface SyncRecord {
  type: RecordType;
  /** Its id within its type. */
  id: string;
  /** The row as it's stored. null: it was deleted. */
  row: object | null;
}

interface Kind {
  table(db: StackedDB): Dexie.Table;
  id(row: never): string;
  /** The table's key for an id. */
  primaryKey?(id: string): IndexableType;
  /** What's sent, if it isn't the row as stored. */
  toValue?(row: never): object;
  /** A row from what another device sent. Throws if it isn't a valid one. */
  read(value: never): object | null;
}

/** A payment is checked against its plan once everything has arrived (dropStrays). */
const anyPlan = (v: { planId?: unknown }): PlanSizes =>
  typeof v?.planId === "string"
    ? new Map([[v.planId, { id: v.planId, installmentCount: Infinity }]])
    : new Map();

const byId = (row: { id: string }) => row.id;

const KINDS: Record<RecordType, Kind> = {
  plan: { table: (db) => db.plans, id: byId, read: (v) => parsePlan(v, 0) },
  payment: {
    table: (db) => db.paymentStatuses,
    id: (row: PaymentStatusOverride) => `${row.planId}#${row.index}`,
    primaryKey: (id) => {
      const at = id.lastIndexOf("#");
      return [id.slice(0, at), Number(id.slice(at + 1))];
    },
    read: (v) => parseStatus(v, 0, anyPlan(v)),
  },
  extra_payment: {
    table: (db) => db.extraPayments,
    id: byId,
    read: (v: ExtraPayment) => parseExtra(v, 0, anyPlan(v)),
  },
  pay_schedule: {
    table: (db) => db.paySchedule,
    id: byId,
    read: (v) => {
      const schedule = parsePaySchedule(v);
      return schedule && { id: PAY_SCHEDULE_ID, ...schedule };
    },
  },
  subscription: {
    table: (db) => db.subscriptions,
    id: byId,
    toValue: (row: StoredSubscription) => normalizeSubscription(row),
    read: (v) => parseSubscription(v, 0),
  },
  debt: { table: (db) => db.debts, id: byId, read: (v) => parseDebt(v, 0) },
  bill: { table: (db) => db.bills, id: byId, read: (v) => parseBill(v, 0) },
};

const isRecordType = (type: string): type is RecordType =>
  (RECORD_TYPES as readonly string[]).includes(type);

/** "plan:…": one name for a record across every type. */
export const keyOf = ({ type, id }: Pick<SyncRecord, "type" | "id">) => `${type}:${id}`;

export function splitKey(key: string): { type: RecordType; id: string } {
  const at = key.indexOf(":");
  return { type: key.slice(0, at) as RecordType, id: key.slice(at + 1) };
}

/**
 * Text that's equal exactly when two rows are, whatever order their fields are
 * in. It's compared with what an earlier version of Stacked wrote (SyncRow),
 * so it must keep reading the same for a row nobody has edited. If an update
 * changes it, by adding a field to stored rows or in normalizeSubscription,
 * every device takes every record for a new edit and overwrites the others'.
 * That update has to rewrite SyncRow's text in the same step.
 */
export function jsonOf({ type, row }: Pick<SyncRecord, "type" | "row">): string | null {
  if (!row) return null;
  const { toValue } = KINDS[type];
  return JSON.stringify(toValue ? toValue(row as never) : row, (_, value) =>
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  );
}

/**
 * What another device sent, checked the way an imported backup is, or
 * undefined if this version can't use it: not a record, damaged, or a kind
 * that only a newer Stacked knows.
 */
export function readRecord(type: string, value: unknown): SyncRecord | undefined {
  if (!isRecordType(type) || typeof value !== "object" || value === null) return undefined;
  const { id, value: sent } = value as { id?: unknown; value?: unknown };
  if (typeof id !== "string" || id === "") return undefined;
  if (sent === null) return { type, id, row: null };
  try {
    const row = KINDS[type].read(sent as never);
    // Filed under the wrong name, it would never match its own copy again.
    return row && KINDS[type].id(row as never) === id ? { type, id, row } : undefined;
  } catch {
    return undefined;
  }
}

/** What's sealed and sent for a record. Its id is inside: outside it's scrambled. */
export const toSend = (key: string, json: string | null) => ({
  id: splitKey(key).id,
  value: json === null ? null : (JSON.parse(json) as object),
});

// ---------------------------------------------------------------------------
// The device's tables
// ---------------------------------------------------------------------------

export const syncedTables = (db: StackedDB): Dexie.Table[] =>
  RECORD_TYPES.map((type) => KINDS[type].table(db));

/** Every record on this device that syncs. */
export async function readRecords(db: StackedDB): Promise<SyncRecord[]> {
  // The sample data has its own database. This is the only way in, so a
  // mistake anywhere else still can't send it.
  if (db.name === DEMO_DB_NAME) throw new Error("Sample data never syncs.");
  const rows = await Promise.all(RECORD_TYPES.map((type) => KINDS[type].table(db).toArray()));
  return RECORD_TYPES.flatMap((type, i) =>
    rows[i].map((row) => ({ type, id: KINDS[type].id(row as never), row })),
  );
}

/** Saves records on this device, deletes included. Call it inside a transaction. */
export async function writeRecords(db: StackedDB, records: SyncRecord[]): Promise<void> {
  for (const type of RECORD_TYPES) {
    const { table, primaryKey } = KINDS[type];
    const own = records.filter((r) => r.type === type);
    const gone = own.filter((r) => !r.row).map((r) => primaryKey?.(r.id) ?? r.id);
    const rows = own.flatMap((r) => (r.row ? [r.row] : []));
    if (gone.length > 0) await table(db).bulkDelete(gone);
    if (rows.length > 0) await table(db).bulkPut(rows);
  }
}
