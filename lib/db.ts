import Dexie, { type EntityTable } from "dexie";
import type { PaymentStatusOverride, Plan } from "./types";

/*
 * IndexedDB via Dexie. Browser only: import this only from client code that
 * renders inside <BrowserOnly>. Creating the Dexie instance doesn't touch
 * IndexedDB; the first query opens it.
 *
 * Stored: plans + paid/missed overrides. Payments are never stored; they're
 * regenerated from the plan (see lib/plan-payments.ts).
 */

export class StackedDB extends Dexie {
  plans!: EntityTable<Plan, "id">;
  paymentStatuses!: Dexie.Table<PaymentStatusOverride, [string, number]>;

  constructor(name = "stacked") {
    super(name);
    this.version(1).stores({
      plans: "id, createdAt",
      paymentStatuses: "[planId+index], planId",
    });
  }
}

export const db = new StackedDB();
