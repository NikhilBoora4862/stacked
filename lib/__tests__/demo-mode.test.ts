import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isDemoMode, StackedDB, type FlagStorage } from "@/lib/db";
import { enterDemo, exitDemo } from "@/lib/demo-mode";
import { addPlan, readAllData, savePaySchedule } from "@/lib/repo";

let n = 0;
let real: StackedDB;
let demo: StackedDB;
let storage: FlagStorage;

beforeEach(async () => {
  real = new StackedDB(`real-${n}`);
  demo = new StackedDB(`demo-${n++}`);
  const map = new Map<string, string>();
  storage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
  await addPlan(
    {
      id: "mine",
      provider: "sezzle",
      merchant: "My store",
      purchaseCents: 5000,
      planType: "pay_in_4",
      startDate: "2026-11-01",
      installmentCount: 4,
      firstPaymentAtPurchase: true,
      createdAt: "2026-11-01T12:00:00.000Z",
    },
    real,
  );
  await savePaySchedule(
    { frequency: "weekly", nextPayDate: "2026-12-04", netPayCents: 50000 },
    real,
  );
});

afterEach(async () => {
  await real.delete();
  await demo.delete();
});

describe("demo mode", () => {
  it("enterDemo fills only the demo database and sets the flag", async () => {
    const before = await readAllData(real);
    await enterDemo("2026-11-30", demo, storage);

    expect(isDemoMode(storage)).toBe(true);
    const demoData = await readAllData(demo);
    expect(demoData.plans.length).toBe(5);
    expect(demoData.plans.every((p) => p.id.startsWith("demo-"))).toBe(true);
    expect(demoData.paySchedule).not.toBeNull();
    expect(await readAllData(real)).toEqual(before);
  });

  it("exitDemo deletes the demo database and leaves real data alone", async () => {
    const before = await readAllData(real);
    await enterDemo("2026-11-30", demo, storage);
    await exitDemo(demo, storage);

    expect(isDemoMode(storage)).toBe(false);
    expect(await Dexie.exists(demo.name)).toBe(false);
    expect(await readAllData(real)).toEqual(before);
  });

  it("exiting twice is harmless", async () => {
    await enterDemo("2026-11-30", demo, storage);
    await exitDemo(demo, storage);
    await expect(exitDemo(demo, storage)).resolves.toBeUndefined();
    expect(isDemoMode(storage)).toBe(false);
  });

  it("is off with no storage", () => {
    expect(isDemoMode(null)).toBe(false);
  });
});
