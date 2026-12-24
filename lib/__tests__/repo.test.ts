import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Dexie from "dexie";
import { PAY_SCHEDULE_ID, StackedDB } from "@/lib/db";
import { buildDemoData } from "@/lib/demo";
import { paymentsForPlan } from "@/lib/plan-payments";
import {
  addPlan,
  deleteBill,
  deletePlan,
  dismissFinding,
  getPaymentStatus,
  putBill,
  readAllData,
  replaceAllData,
  restorePaymentStatus,
  restorePlan,
  savePaySchedule,
  setPaymentStatus,
  snapshotPlan,
  updatePlan,
} from "@/lib/repo";
import type { Bill, Plan } from "@/lib/types";

let db: StackedDB;
let n = 0;

beforeEach(async () => {
  db = new StackedDB(`test-${n++}`);
  await db.open();
});

afterEach(async () => {
  await db.delete();
});

function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: "a",
    provider: "afterpay",
    merchant: "Nike",
    purchaseCents: 10000,
    planType: "pay_in_4",
    startDate: "2026-03-06",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    createdAt: "2026-03-06T12:00:00.000Z",
    ...overrides,
  };
}

const statusesFor = (planId: string) =>
  db.paymentStatuses.where("planId").equals(planId).toArray();

describe("repo", () => {
  it("adds and reads plans", async () => {
    await addPlan(plan(), db);
    await addPlan(plan({ id: "b", merchant: "Target" }), db);
    expect((await db.plans.toArray()).map((p) => p.merchant).sort()).toEqual([
      "Nike",
      "Target",
    ]);
  });

  it("sets paid (with paidAt), missed, and back to upcoming", async () => {
    await addPlan(plan(), db);
    await setPaymentStatus("a", 0, "paid", db, "2026-03-06");
    await setPaymentStatus("a", 1, "missed", db);

    const merged = paymentsForPlan(plan(), await statusesFor("a"));
    expect(merged.map((p) => p.status)).toEqual([
      "paid",
      "missed",
      "upcoming",
      "upcoming",
    ]);
    expect(merged[0].paidAt).toBe("2026-03-06");

    await setPaymentStatus("a", 0, "upcoming", db);
    expect(await statusesFor("a")).toEqual([
      { planId: "a", index: 1, status: "missed" },
    ]);
  });

  it("switching paid → missed drops paidAt", async () => {
    await setPaymentStatus("a", 0, "paid", db, "2026-03-06");
    await setPaymentStatus("a", 0, "missed", db);
    expect(await statusesFor("a")).toEqual([
      { planId: "a", index: 0, status: "missed" },
    ]);
  });

  it("updatePlan keeps statuses when clearStatuses is false", async () => {
    await addPlan(plan(), db);
    await setPaymentStatus("a", 0, "paid", db, "2026-03-06");
    await updatePlan(
      plan({ purchaseCents: 20000 }),
      { clearStatuses: false },
      db,
    );

    expect((await db.plans.get("a"))?.purchaseCents).toBe(20000);
    expect(await statusesFor("a")).toHaveLength(1);
  });

  it("updatePlan clears only this plan's statuses when asked", async () => {
    await addPlan(plan(), db);
    await addPlan(plan({ id: "b" }), db);
    await setPaymentStatus("a", 0, "paid", db);
    await setPaymentStatus("a", 1, "missed", db);
    await setPaymentStatus("b", 0, "paid", db);

    await updatePlan(
      plan({ planType: "monthly", installmentCount: 6, aprPercent: 0 }),
      { clearStatuses: true },
      db,
    );

    expect((await db.plans.get("a"))?.installmentCount).toBe(6);
    expect(await statusesFor("a")).toEqual([]);
    expect(await statusesFor("b")).toHaveLength(1);
  });

  it("deletePlan removes the plan and its overrides, leaving other plans alone", async () => {
    await addPlan(plan(), db);
    await addPlan(plan({ id: "b" }), db);
    await setPaymentStatus("a", 0, "paid", db);
    await setPaymentStatus("a", 2, "missed", db);
    await setPaymentStatus("b", 1, "paid", db);

    await deletePlan("a", db);

    expect(await db.plans.get("a")).toBeUndefined();
    expect(await statusesFor("a")).toEqual([]);
    expect(await db.plans.get("b")).toBeDefined();
    expect(await statusesFor("b")).toHaveLength(1);
  });

  it("deletePlan is atomic: a failure rolls back the override deletes", async () => {
    await addPlan(plan(), db);
    await setPaymentStatus("a", 0, "paid", db);

    // Make the plan delete fail inside the transaction.
    db.plans.hook("deleting", () => {
      throw new Error("boom");
    });

    await expect(deletePlan("a", db)).rejects.toThrow("boom");
    expect(await db.plans.get("a")).toBeDefined();
    expect(await statusesFor("a")).toHaveLength(1);
  });
});

describe("pay schedule", () => {
  it("starts empty", async () => {
    expect(await db.paySchedule.get(PAY_SCHEDULE_ID)).toBeUndefined();
  });

  it("saves a single record and overwrites it", async () => {
    await savePaySchedule(
      { frequency: "biweekly", nextPayDate: "2026-12-04", netPayCents: 110000 },
      db,
    );
    await savePaySchedule(
      { frequency: "weekly", nextPayDate: "2026-12-11", netPayCents: 55000 },
      db,
    );
    expect(await db.paySchedule.toArray()).toEqual([
      {
        id: PAY_SCHEDULE_ID,
        frequency: "weekly",
        nextPayDate: "2026-12-11",
        netPayCents: 55000,
      },
    ]);
  });

  it("upgrading a v2 database adds an empty extra payments table", async () => {
    const name = `upgrade-${n++}`;
    const v2 = new Dexie(name);
    v2.version(1).stores({
      plans: "id, createdAt",
      paymentStatuses: "[planId+index], planId",
    });
    v2.version(2).stores({ paySchedule: "id" });
    await v2.table("plans").add(plan());
    v2.close();

    const upgraded = new StackedDB(name);
    try {
      expect(await upgraded.plans.count()).toBe(1);
      expect(await upgraded.extraPayments.count()).toBe(0);
    } finally {
      await upgraded.delete();
    }
  });

  it("upgrading a v1 database keeps existing plans and statuses", async () => {
    const name = `upgrade-${n++}`;
    const v1 = new Dexie(name);
    v1.version(1).stores({
      plans: "id, createdAt",
      paymentStatuses: "[planId+index], planId",
    });
    await v1.table("plans").add(plan());
    await v1
      .table("paymentStatuses")
      .put({ planId: "a", index: 0, status: "paid" });
    v1.close();

    const upgraded = new StackedDB(name);
    try {
      expect(await upgraded.plans.get("a")).toMatchObject({ merchant: "Nike" });
      expect(await upgraded.paymentStatuses.count()).toBe(1);
      expect(await upgraded.paySchedule.count()).toBe(0);
    } finally {
      await upgraded.delete();
    }
  });
});

describe("replaceAllData", () => {
  const incoming = {
    plans: [plan({ id: "new", merchant: "Target" })],
    paymentStatuses: [{ planId: "new", index: 1, status: "missed" as const }],
    extraPayments: [
      {
        id: "x",
        planId: "new",
        kind: "extra" as const,
        amountCents: 500,
        date: "2026-03-10",
        allocations: [{ index: 3, cents: 500 }],
        createdAt: "2026-03-10T12:00:00.000Z",
      },
    ],
    paySchedule: {
      frequency: "monthly" as const,
      nextPayDate: "2026-12-31",
      netPayCents: 300000,
    },
  };

  it("replaces plans, statuses and the pay schedule", async () => {
    await addPlan(plan(), db);
    await setPaymentStatus("a", 0, "paid", db, "2026-03-06");
    await savePaySchedule(
      { frequency: "weekly", nextPayDate: "2026-12-04", netPayCents: 50000 },
      db,
    );

    await replaceAllData(incoming, db);
    expect(await readAllData(db)).toEqual({ ...incoming, subscriptions: [], transactions: [], watchdogDismissals: [], debts: [], bills: [] });
  });

  it("clears the pay schedule when the import has none", async () => {
    await savePaySchedule(
      { frequency: "weekly", nextPayDate: "2026-12-04", netPayCents: 50000 },
      db,
    );
    await replaceAllData({ ...incoming, paySchedule: null }, db);
    expect((await readAllData(db)).paySchedule).toBeNull();
  });

  it("is atomic: a failed write leaves the old data in place", async () => {
    await addPlan(plan(), db);
    await setPaymentStatus("a", 0, "paid", db, "2026-03-06");
    const before = await readAllData(db);

    db.paymentStatuses.hook("creating", () => {
      throw new Error("boom");
    });
    await expect(replaceAllData(incoming, db)).rejects.toThrow();
    expect(await readAllData(db)).toEqual(before);
  });
});

describe("undo", () => {
  it.each([
    ["upcoming → paid", undefined, "paid"],
    ["upcoming → missed", undefined, "missed"],
    ["paid → upcoming", "paid", "upcoming"],
    ["missed → paid", "missed", "paid"],
    ["paid → missed", "paid", "missed"],
  ] as const)("puts a status change back exactly: %s", async (_, start, next) => {
    await addPlan(plan(), db);
    if (start) await setPaymentStatus("a", 1, start, db, "2026-03-10");
    const before = await readAllData(db);

    const previous = await getPaymentStatus("a", 1, db);
    await setPaymentStatus("a", 1, next, db, "2026-03-20");
    await restorePaymentStatus("a", 1, previous, db);

    // paidAt included: undoing doesn't restamp the original paid date.
    expect(await readAllData(db)).toEqual(before);
  });

  it("brings a deleted plan back with its statuses", async () => {
    await addPlan(plan(), db);
    await setPaymentStatus("a", 0, "paid", db, "2026-03-06");
    await setPaymentStatus("a", 1, "missed", db);
    const before = await readAllData(db);

    const snapshot = await snapshotPlan("a", db);
    await deletePlan("a", db);
    expect((await readAllData(db)).plans).toEqual([]);

    await restorePlan(snapshot!, db);
    expect(await readAllData(db)).toEqual(before);
  });

  it("undoes an edit that cleared statuses", async () => {
    await addPlan(plan(), db);
    await setPaymentStatus("a", 0, "paid", db, "2026-03-06");
    const before = await readAllData(db);

    const snapshot = await snapshotPlan("a", db);
    await updatePlan(
      plan({ planType: "monthly", installmentCount: 6 }),
      { clearStatuses: true },
      db,
    );
    await restorePlan(snapshot!, db);
    expect(await readAllData(db)).toEqual(before);
  });

  it("drops statuses an edit added when restoring the old plan", async () => {
    await addPlan(plan(), db);
    const snapshot = await snapshotPlan("a", db);
    await setPaymentStatus("a", 2, "paid", db, "2026-04-03");
    await restorePlan(snapshot!, db);
    expect(await getPaymentStatus("a", 2, db)).toBeUndefined();
  });

  it("has no snapshot for a plan that doesn't exist", async () => {
    expect(await snapshotPlan("nope", db)).toBeUndefined();
  });

  it("undoes an import by replacing with what was there before", async () => {
    await addPlan(plan(), db);
    await setPaymentStatus("a", 0, "paid", db, "2026-03-06");
    const before = await readAllData(db);
    await replaceAllData(
      { plans: [plan({ id: "b", merchant: "Zara" })], paymentStatuses: [], paySchedule: null },
      db,
    );
    await replaceAllData(before, db);
    expect(await readAllData(db)).toEqual(before);
  });

  describe("of an import", () => {
    const bill = (id: string, name = id): Bill => ({
      id,
      name,
      amountCents: 1000,
      frequency: "monthly",
      dueDate: "2026-12-31",
      category: "utilities",
      createdAt: "2026-12-20T12:00:00.000Z",
    });

    it("puts everything back exactly, statements and all", async () => {
      await replaceAllData(buildDemoData("2026-12-24"), db);
      await db.transactions.bulkPut([
        { id: "t1", date: "2026-12-01", description: "One" },
        { id: "t2", date: "2026-12-02", description: "Two" },
      ] as never);
      await dismissFinding("fee:one", "2026-12-24T00:00:00.000Z", db);
      const before = await readAllData(db);
      const undo = await replaceAllData(
        {
          plans: [{ ...before.plans[0], merchant: "Changed" }, plan({ id: "b", merchant: "Zara" })],
          paymentStatuses: [{ planId: "b", index: 0, status: "missed" }],
          paySchedule: null,
          subscriptions: [],
          transactions: [],
          debts: [],
        },
        db,
      );
      expect((await readAllData(db)).plans).toHaveLength(2);
      await undo();
      expect(await readAllData(db)).toEqual(before);
    });

    it("leaves alone what's been added, changed or deleted since, by another device say", async () => {
      for (const id of ["kept", "dropped", "changed", "deleted"]) await putBill(bill(id), db);
      const undo = await replaceAllData(
        {
          plans: [],
          paymentStatuses: [],
          paySchedule: null,
          bills: [bill("kept"), bill("changed", "As imported"), bill("deleted"), bill("imported")],
        },
        db,
      );
      await putBill(bill("arrived", "From another device"), db);
      await putBill(bill("changed", "Changed on another device"), db);
      await deleteBill("deleted", db);
      await undo();
      expect((await db.bills.toArray()).map((b) => b.name).sort()).toEqual([
        "Changed on another device",
        "From another device",
        "dropped",
        "kept",
      ]);
    });

    it("a payment whose plan hadn't arrived yet comes back, though the import had that plan", async () => {
      await setPaymentStatus("on its way", 0, "paid", db, "2026-12-20");
      const before = await readAllData(db);
      const undo = await replaceAllData(
        {
          plans: [plan({ id: "on its way" })],
          paymentStatuses: [{ planId: "on its way", index: 0, status: "missed" }],
          paySchedule: null,
        },
        db,
      );
      await setPaymentStatus("on its way", 1, "paid", db, "2026-12-24");
      await undo();
      expect(await readAllData(db)).toEqual(before);
    });

    it("a payment marked on an imported plan goes with the plan", async () => {
      await addPlan(plan(), db);
      const undo = await replaceAllData(
        { plans: [plan({ id: "b" })], paymentStatuses: [], paySchedule: null },
        db,
      );
      await setPaymentStatus("b", 1, "paid", db, "2026-12-24");
      await undo();
      expect((await db.plans.toArray()).map((p) => p.id)).toEqual(["a"]);
      expect(await db.paymentStatuses.toArray()).toEqual([]);
    });
  });
});
