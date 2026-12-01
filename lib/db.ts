import Dexie, { type EntityTable } from "dexie";
import type { PaymentStatusOverride, PaySchedule, Plan } from "./types";

/*
 * IndexedDB via Dexie. Browser only: import this only from client code that
 * renders inside <BrowserOnly>. Creating the Dexie instance doesn't touch
 * IndexedDB; the first query opens it.
 *
 * Stored: plans, paid/missed overrides, and the single pay schedule.
 * Payments are never stored; they're regenerated from the plan (see
 * lib/plan-payments.ts).
 */

/** The pay schedule is a single record under this id. */
export const PAY_SCHEDULE_ID = "default";

export interface StoredPaySchedule extends PaySchedule {
  id: typeof PAY_SCHEDULE_ID;
}

export class StackedDB extends Dexie {
  plans!: EntityTable<Plan, "id">;
  paymentStatuses!: Dexie.Table<PaymentStatusOverride, [string, number]>;
  paySchedule!: Dexie.Table<StoredPaySchedule, string>;

  constructor(name = "stacked") {
    super(name);
    this.version(1).stores({
      plans: "id, createdAt",
      paymentStatuses: "[planId+index], planId",
    });
    // v2: one pay schedule record. Existing tables are untouched.
    this.version(2).stores({ paySchedule: "id" });
  }
}

export const db = new StackedDB();
