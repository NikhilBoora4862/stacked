import Dexie, { type EntityTable } from "dexie";
import type { DataKey } from "./crypto";
import type {
  Bill,
  Debt,
  ExtraPayment,
  PaymentStatusOverride,
  PaySchedule,
  Plan,
  StoredSubscription,
  StoredTransaction,
  WatchdogDismissal,
} from "./types";

/*
 * IndexedDB via Dexie. Browser only: import this only from client code that
 * renders inside <BrowserOnly>. Creating the Dexie instance doesn't touch
 * IndexedDB; the first query opens it.
 *
 * Stored: plans, paid/missed overrides, extra payments, the single pay
 * schedule, subscriptions, transactions imported from statements, the
 * statement findings the user called normal, loans and cards, and bills.
 * Payments are never stored; they're regenerated from the plan (see
 * lib/plan-payments.ts). With an account that syncs, also what sync needs
 * to know (lib/sync-local.ts).
 *
 * Demo mode uses a separate database (DEMO_DB_NAME), never the real one, so
 * sample plans can't mix with a user's own. getDb() picks between them.
 */

export const REAL_DB_NAME = "stacked";
export const DEMO_DB_NAME = "stacked-demo";
import { DEMO_FLAG_KEY } from "./sample-flag";

export { DEMO_FLAG_KEY };

/** The pay schedule is a single record under this id. */
export const PAY_SCHEDULE_ID = "default";

export interface StoredPaySchedule extends PaySchedule {
  id: typeof PAY_SCHEDULE_ID;
}

/** How sync last saw one record. Stays on this device. */
export interface SyncRow {
  /** Its type and id: "plan:…", "payment:…". */
  key: string;
  /** What it held, as text to compare with. null: it was deleted. */
  json: string | null;
  /** When it was last edited, in milliseconds. The latest edit wins. */
  updatedAt: number;
  /** 1 until the server has it. (IndexedDB can't look up true and false.) */
  dirty: 0 | 1;
}

/** Which account this device syncs with, and how far it's got. One row. */
export interface SyncState {
  id: "sync";
  userId: string;
  /** The data key the account had when this device joined. */
  keyId: string;
  /** The number of the last change read from the server. */
  cursor: number;
  /** Records in the account this version of Stacked couldn't read. */
  unreadable: number;
  /** When a sync last finished, in milliseconds. */
  syncedAt: number | null;
  /** Only with "Remember on this device". Can't be read back out. */
  dataKey?: DataKey;
}

export class StackedDB extends Dexie {
  plans!: EntityTable<Plan, "id">;
  paymentStatuses!: Dexie.Table<PaymentStatusOverride, [string, number]>;
  paySchedule!: Dexie.Table<StoredPaySchedule, string>;
  extraPayments!: EntityTable<ExtraPayment, "id">;
  /** Read through normalizeSubscription: rows may be from an older version. */
  subscriptions!: EntityTable<StoredSubscription, "id">;
  /** Rows imported from bank statements, keyed by a hash of the row (lib/statement.ts). */
  transactions!: EntityTable<StoredTransaction, "id">;
  /** Statement findings marked "This is normal": never shown again. */
  watchdogDismissals!: EntityTable<WatchdogDismissal, "id">;
  /** Loans and credit cards; their schedules are worked out (lib/debts.ts). */
  debts!: Dexie.Table<Debt, string>;
  bills!: EntityTable<Bill, "id">;
  syncRows!: EntityTable<SyncRow, "key">;
  syncState!: EntityTable<SyncState, "id">;

  constructor(name = REAL_DB_NAME) {
    super(name);
    this.version(1).stores({
      plans: "id, createdAt",
      paymentStatuses: "[planId+index], planId",
    });
    // v2: one pay schedule record. Existing tables are untouched.
    this.version(2).stores({ paySchedule: "id" });
    // v3: extra payments, by plan. Existing tables are untouched.
    this.version(3).stores({ extraPayments: "id, planId" });
    // v4: subscriptions. A new, empty table: nothing to migrate, and the
    // tables above are untouched.
    this.version(4).stores({ subscriptions: "id, createdAt" });
    // v5: free trials get isTrial, trialEndsOn and priceAfterTrial. No
    // upgrade function: stored subscriptions are left exactly as they are,
    // and every read fills in what an older row lacks (normalizeSubscription:
    // no isTrial is not a trial; the old status "trial" is a trial). The
    // bump closes the database in any tab still running the old code, so
    // it can't keep writing the old shape alongside the new one.
    this.version(5).stores({ subscriptions: "id, createdAt" });
    // v6: two new, empty tables for Import a statement. No upgrade
    // function: every table above keeps its rows and indexes as they are.
    // A transaction's id is a hash of its date, amount, description and
    // account, so importing the same file twice adds nothing.
    this.version(6).stores({
      transactions: "id, date, merchantKey, importedAt",
      watchdogDismissals: "id",
    });
    // v7: two new, empty tables for Loans. No upgrade function: every
    // table above keeps its rows and indexes as they are.
    this.version(7).stores({ debts: "id, createdAt", bills: "id, createdAt" });
    // v8: two new, empty tables for sync. No upgrade function: every table
    // above keeps its rows and indexes as they are, and without an account
    // both stay empty. They're here and not in a database of their own so
    // that a change and the note that it arrived are saved together, and so
    // that losing this database can't leave behind notes that make an empty
    // device look like someone deleted everything.
    this.version(8).stores({ syncRows: "key, dirty", syncState: "id" });
  }
}

/** Where the demo-mode flag lives. localStorage in the browser. */
export interface FlagStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function browserStorage(): FlagStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // storage blocked
  }
}

export function isDemoMode(storage = browserStorage()): boolean {
  return storage?.getItem(DEMO_FLAG_KEY) === "1";
}

export function setDemoFlag(on: boolean, storage = browserStorage()): void {
  if (!storage) throw new Error("Browser storage is unavailable.");
  if (on) storage.setItem(DEMO_FLAG_KEY, "1");
  else storage.removeItem(DEMO_FLAG_KEY);
}

let realDb: StackedDB | undefined;
let demoDb: StackedDB | undefined;

export function realDatabase(): StackedDB {
  return (realDb ??= new StackedDB(REAL_DB_NAME));
}

export function demoDatabase(): StackedDB {
  return (demoDb ??= new StackedDB(DEMO_DB_NAME));
}

/** The database the app should read and write right now. */
export function getDb(): StackedDB {
  return isDemoMode() ? demoDatabase() : realDatabase();
}
