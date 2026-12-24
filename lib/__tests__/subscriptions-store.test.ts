import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import { PAY_SCHEDULE_ID, StackedDB } from "@/lib/db";
import {
  deleteSubscription,
  getSubscription,
  putSubscription,
  readAllData,
  replaceAllData,
} from "@/lib/repo";
import { withCancelled, withPriceChange } from "@/lib/subscriptions";
import type { Plan, Subscription } from "@/lib/types";

/*
 * The subscriptions store (Dexie v4) and the upgrade from v3: a database
 * made before subscriptions existed keeps every plan, status, extra payment
 * and pay schedule, and gains an empty subscriptions table.
 */

const names: string[] = [];
let n = 0;
const fresh = () => {
  const name = `subs-${n++}`;
  names.push(name);
  return name;
};

afterEach(async () => {
  for (const name of names.splice(0)) await Dexie.delete(name);
});

const plan: Plan = {
  id: "p1",
  provider: "klarna",
  merchant: "Zara",
  purchaseCents: 8999,
  planType: "pay_in_4",
  startDate: "2026-11-21",
  installmentCount: 4,
  firstPaymentAtPurchase: true,
  createdAt: "2026-11-21T12:00:00.000Z",
};

const netflix: Subscription = {
  id: "s1",
  name: "Netflix",
  priceCents: 1549,
  cycle: "monthly",
  nextRenewal: "2026-12-04",
  status: "active",
  isTrial: false,
  category: "streaming",
  priceHistory: [{ date: "2026-02-04", priceCents: 1549 }],
  createdAt: "2026-02-04T12:00:00.000Z",
};

/** The v3 schema, exactly as it shipped before subscriptions. */
async function makeV3Database(name: string) {
  const old = new Dexie(name);
  old.version(1).stores({
    plans: "id, createdAt",
    paymentStatuses: "[planId+index], planId",
  });
  old.version(2).stores({ paySchedule: "id" });
  old.version(3).stores({ extraPayments: "id, planId" });
  await old.open();
  await old.table("plans").add(plan);
  await old.table("paymentStatuses").add({
    planId: "p1",
    index: 0,
    status: "paid",
    paidAt: "2026-11-21",
  });
  await old.table("extraPayments").add({
    id: "x1",
    planId: "p1",
    kind: "extra",
    amountCents: 500,
    date: "2026-11-25",
    allocations: [{ index: 3, cents: 500 }],
    createdAt: "2026-11-25T12:00:00.000Z",
  });
  await old.table("paySchedule").put({
    id: PAY_SCHEDULE_ID,
    frequency: "biweekly",
    nextPayDate: "2026-12-04",
    netPayCents: 115000,
  });
  old.close();
}

describe("upgrading from v3", () => {
  it("keeps everything stored before and adds an empty subscriptions table", async () => {
    const name = fresh();
    await makeV3Database(name);
    const db = new StackedDB(name);
    await db.open();
    expect(db.verno).toBe(8); // v4 added subscriptions; v5 changed no tables; v6, v7 and v8 added two each
    const data = await readAllData(db);
    expect(data.plans).toEqual([plan]);
    expect(data.paymentStatuses).toHaveLength(1);
    expect(data.extraPayments).toHaveLength(1);
    expect(data.paySchedule).toMatchObject({ netPayCents: 115000 });
    expect(data.subscriptions).toEqual([]);
    // And the new table works.
    await putSubscription(netflix, db);
    expect(await getSubscription("s1", db)).toEqual(netflix);
    db.close();
  });
});

describe("subscriptions in the store", () => {
  it("adds, edits, cancels and deletes", async () => {
    const db = new StackedDB(fresh());
    await putSubscription(netflix, db);
    await putSubscription(withPriceChange(netflix, 1799, "2026-12-01"), db);
    expect((await getSubscription("s1", db))?.priceCents).toBe(1799);
    await putSubscription(withCancelled((await getSubscription("s1", db))!), db);
    expect((await getSubscription("s1", db))?.status).toBe("cancelled");
    await deleteSubscription("s1", db);
    expect(await getSubscription("s1", db)).toBeUndefined();
    db.close();
  });

  it("exports them oldest first; a restore replaces them only if it has them", async () => {
    const db = new StackedDB(fresh());
    const older = { ...netflix, id: "s0", name: "iCloud+", createdAt: "2025-01-01T00:00:00.000Z" };
    await putSubscription(netflix, db);
    await putSubscription(older, db);
    expect((await readAllData(db)).subscriptions?.map((s) => s.id)).toEqual(["s0", "s1"]);

    // A backup from before subscriptions existed leaves them as they are.
    await replaceAllData(
      { plans: [plan], paymentStatuses: [], paySchedule: null },
      db,
    );
    expect((await readAllData(db)).subscriptions?.map((s) => s.id)).toEqual(["s0", "s1"]);

    // One with a section, even an empty one, replaces them.
    await replaceAllData(
      { plans: [plan], paymentStatuses: [], paySchedule: null, subscriptions: [] },
      db,
    );
    expect((await readAllData(db)).subscriptions).toEqual([]);

    await replaceAllData(
      { plans: [], paymentStatuses: [], paySchedule: null, subscriptions: [netflix] },
      db,
    );
    expect((await readAllData(db)).subscriptions).toEqual([netflix]);
    db.close();
  });
});
