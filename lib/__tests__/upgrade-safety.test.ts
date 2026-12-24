import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildBackupFile,
  parseBackup,
  serializeBackup,
  type BackupData,
} from "@/lib/backup";
import {
  DEMO_FLAG_KEY,
  PAY_SCHEDULE_ID,
  StackedDB,
  isDemoMode,
  type FlagStorage,
} from "@/lib/db";
import { buildDemoData } from "@/lib/demo";
import { enterDemo, exitDemo } from "@/lib/demo-mode";
import { allocateExtra } from "@/lib/extra-payment";
import { paymentsForPlan } from "@/lib/plan-payments";
import { readAllData, replaceAllData } from "@/lib/repo";
import { THEME_KEY, readThemePreference } from "@/lib/theme";
import type {
  ExtraPayment,
  PaySchedule,
  PaymentStatusOverride,
  Plan,
  Subscription,
} from "@/lib/types";

/*
 * Is the v4 upgrade (the subscriptions store) safe for people who already
 * use Stacked? main ships schema v3, so that's what's on their devices.
 * These tests build a v3 database exactly as main declares it, fill it the
 * way the app would, open it with today's StackedDB, and check nothing was
 * lost or changed: the raw rows, what the app reads, and the payments it
 * works out from them. Also: old backups, a round trip with subscriptions,
 * and sample mode across the upgrade. Today's StackedDB is v5 (free trial
 * fields, no table changes), so these also cover going from v3 straight to
 * v5; v4 to v5 is in upgrade-v5.test.ts.
 */

const TODAY = "2026-12-03";
/**
 * Today's schema version. v5 (free trial fields) changed no tables; v6
 * added two empty ones for Import a statement (see upgrade-v6.test.ts).
 */
const LATEST_VERSION = 8;

// ---------------------------------------------------------------------------
// Fixtures: what a real user's v3 database holds
// ---------------------------------------------------------------------------

const plans: Plan[] = [
  {
    id: "plan-nike",
    provider: "afterpay",
    merchant: "Nike",
    purchaseCents: 14000,
    planType: "pay_in_4",
    startDate: "2026-11-13",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    createdAt: "2026-11-13T18:22:05.114Z",
  },
  {
    // Odd cents: $89.99 over 4 puts the remainder on the first payment.
    id: "plan-zara",
    provider: "klarna",
    merchant: "Zara",
    purchaseCents: 8999,
    planType: "pay_in_4",
    startDate: "2026-11-21",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    notes: "Return the jacket if it doesn't fit",
    createdAt: "2026-11-21T09:03:41.870Z",
  },
  {
    // Monthly with APR, starting on the 31st (clamps in short months).
    id: "plan-apple",
    provider: "affirm",
    merchant: "Apple",
    purchaseCents: 129900,
    planType: "monthly",
    startDate: "2026-01-31",
    installmentCount: 12,
    aprPercent: 15,
    firstPaymentAtPurchase: false,
    createdAt: "2026-01-31T20:10:00.000Z",
  },
  {
    id: "plan-bestbuy",
    provider: "zip",
    merchant: "Best Buy",
    purchaseCents: 22999,
    planType: "pay_in_30",
    startDate: "2026-11-11",
    installmentCount: 1,
    firstPaymentAtPurchase: false,
    createdAt: "2026-11-11T15:45:12.002Z",
  },
  {
    // 0% APR, fully paid off.
    id: "plan-ikea",
    provider: "paypal",
    merchant: "IKEA",
    purchaseCents: 30000,
    planType: "monthly",
    startDate: "2026-02-28",
    installmentCount: 3,
    aprPercent: 0,
    firstPaymentAtPurchase: false,
    createdAt: "2026-02-28T11:00:00.000Z",
  },
  {
    id: "plan-other",
    provider: "other",
    merchant: "Concert tickets",
    purchaseCents: 25050,
    planType: "pay_in_4",
    startDate: "2026-10-30",
    installmentCount: 4,
    firstPaymentAtPurchase: false,
    createdAt: "2026-10-30T22:59:59.999Z",
  },
];

const statuses: PaymentStatusOverride[] = [
  // Nike: first paid on time, second missed.
  { planId: "plan-nike", index: 0, status: "paid", paidAt: "2026-11-13" },
  { planId: "plan-nike", index: 1, status: "missed" },
  // Zara: first paid.
  { planId: "plan-zara", index: 0, status: "paid", paidAt: "2026-11-21" },
  // Apple: ten months paid, the fifth a few days late.
  ...Array.from({ length: 10 }, (_, index): PaymentStatusOverride => ({
    planId: "plan-apple",
    index,
    status: "paid",
    paidAt: index === 4 ? "2026-07-03" : `2026-${String(index + 2).padStart(2, "0")}-28`,
  })),
  // IKEA: all three paid.
  { planId: "plan-ikea", index: 0, status: "paid", paidAt: "2026-03-28" },
  { planId: "plan-ikea", index: 1, status: "paid", paidAt: "2026-04-28" },
  { planId: "plan-ikea", index: 2, status: "paid", paidAt: "2026-05-28" },
  // Concert: first two paid, the second a day late.
  { planId: "plan-other", index: 0, status: "paid", paidAt: "2026-11-13" },
  { planId: "plan-other", index: 1, status: "paid", paidAt: "2026-11-28" },
];

const planById = (id: string) => plans.find((p) => p.id === id)!;
const ownStatuses = (id: string) => statuses.filter((s) => s.planId === id);

/**
 * Extra payments recorded the way the app records them: the split comes
 * from allocateExtra on the plan's payments at the time (last unpaid first),
 * and is stored with the payment so later changes can't move it.
 */
const extras: ExtraPayment[] = (() => {
  const apple = planById("plan-apple");
  const zara = planById("plan-zara");
  const appleExtra: ExtraPayment = {
    id: "extra-apple-1",
    planId: apple.id,
    kind: "extra",
    amountCents: 15000,
    date: "2026-11-20",
    allocations: allocateExtra(
      paymentsForPlan(apple, ownStatuses(apple.id)),
      15000,
    ),
    createdAt: "2026-11-20T13:30:00.000Z",
  };
  const zaraExtra: ExtraPayment = {
    id: "extra-zara-1",
    planId: zara.id,
    kind: "extra",
    amountCents: 2500,
    date: "2026-11-28",
    allocations: allocateExtra(paymentsForPlan(zara, ownStatuses(zara.id)), 2500),
    createdAt: "2026-11-28T08:00:00.000Z",
  };
  return [appleExtra, zaraExtra];
})();

const paySchedule: PaySchedule = {
  frequency: "biweekly",
  nextPayDate: "2026-12-04",
  netPayCents: 115000,
};

const subscriptions: Subscription[] = [
  {
    id: "sub-netflix",
    name: "Netflix",
    priceCents: 1549,
    cycle: "monthly",
    nextRenewal: "2026-12-04",
    status: "active",
    isTrial: false,
    category: "streaming",
    priceHistory: [
      { date: "2025-01-04", priceCents: 1549 },
    ],
    createdAt: "2025-01-04T12:00:00.000Z",
  },
  {
    id: "sub-spotify",
    name: "Spotify Premium",
    priceCents: 1199,
    cycle: "monthly",
    nextRenewal: "2026-12-15",
    status: "active",
    isTrial: false,
    category: "music",
    notes: "Family plan",
    priceHistory: [
      { date: "2025-10-15", priceCents: 1099 },
      { date: "2026-11-24", priceCents: 1199 },
    ],
    createdAt: "2025-10-15T12:00:00.000Z",
  },
  {
    id: "sub-disney",
    name: "Disney+",
    priceCents: 1399,
    cycle: "monthly",
    nextRenewal: "2026-12-06",
    status: "active",
    isTrial: true,
    trialEndsOn: "2026-12-06",
    priceAfterTrial: 1399,
    category: "streaming",
    priceHistory: [{ date: "2026-11-29", priceCents: 1399 }],
    createdAt: "2026-11-29T12:00:00.000Z",
  },
  {
    id: "sub-prime",
    name: "Amazon Prime",
    priceCents: 13900,
    cycle: "yearly",
    nextRenewal: "2027-02-16",
    status: "cancelled",
    isTrial: false,
    category: "shopping",
    priceHistory: [{ date: "2026-02-16", priceCents: 13900 }],
    createdAt: "2026-02-16T12:00:00.000Z",
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const names: string[] = [];
let n = 0;
const fresh = (label: string) => {
  const name = `upgrade-${label}-${n++}`;
  names.push(name);
  return name;
};

afterEach(async () => {
  for (const name of names.splice(0)) await Dexie.delete(name);
});

/** The schema exactly as main declares it, up to `version` (1–3). */
function oldSchema(name: string, version: 1 | 2 | 3): Dexie {
  const db = new Dexie(name);
  db.version(1).stores({
    plans: "id, createdAt",
    paymentStatuses: "[planId+index], planId",
  });
  if (version >= 2) db.version(2).stores({ paySchedule: "id" });
  if (version >= 3) db.version(3).stores({ extraPayments: "id, planId" });
  return db;
}

/** A v3 database holding `data`, written the way main's repo writes it. */
async function makeV3(name: string, data: BackupData): Promise<void> {
  const db = oldSchema(name, 3);
  await db.open();
  await db.table("plans").bulkAdd(data.plans);
  await db.table("paymentStatuses").bulkAdd(data.paymentStatuses);
  await db.table("extraPayments").bulkAdd(data.extraPayments ?? []);
  if (data.paySchedule) {
    await db.table("paySchedule").put({ id: PAY_SCHEDULE_ID, ...data.paySchedule });
  }
  db.close();
}

/** Every row of every table, by primary key order, read without a schema. */
async function rawDump(name: string): Promise<Record<string, unknown[]>> {
  const db = new Dexie(name);
  await db.open(); // dynamic mode: whatever is on disk
  const out: Record<string, unknown[]> = {};
  for (const table of db.tables) out[table.name] = await table.toArray();
  db.close();
  return out;
}

/** What the app shows: each plan's payments, worked out from storage. */
function appPayments(data: BackupData) {
  return Object.fromEntries(
    data.plans.map((p) => [
      p.id,
      paymentsForPlan(p, data.paymentStatuses, data.extraPayments ?? []),
    ]),
  );
}

/** In-memory localStorage, holding the user's settings. */
function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const storage: FlagStorage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
  return { storage, map };
}

const userData: BackupData = {
  plans,
  paymentStatuses: statuses,
  extraPayments: extras,
  paySchedule,
};

const byKey = <T,>(rows: T[], key: (r: T) => string) =>
  [...rows].sort((a, b) => key(a).localeCompare(key(b)));

// ---------------------------------------------------------------------------
// The upgrade
// ---------------------------------------------------------------------------

describe("fixtures are realistic", () => {
  it("records real extra-payment splits, last unpaid payment first", () => {
    // $150 on Apple: covers the last payment, the rest goes on the one before.
    expect(extras[0].allocations.length).toBeGreaterThan(1);
    expect(extras[0].allocations[0].index).toBe(11);
    expect(extras[0].allocations.reduce((s, a) => s + a.cents, 0)).toBe(15000);
    // $25 on Zara: all on the last payment ($22.49), $2.51 on the third.
    expect(extras[1].allocations).toEqual([
      { index: 3, cents: 2249 },
      { index: 2, cents: 251 },
    ]);
  });
});

describe("opening a v3 database with the v4 schema", () => {
  it("keeps every row of every existing table byte for byte", async () => {
    const name = fresh("rows");
    await makeV3(name, userData);
    const before = await rawDump(name);
    expect(Object.keys(before).sort()).toEqual([
      "extraPayments",
      "paySchedule",
      "paymentStatuses",
      "plans",
    ]);

    const db = new StackedDB(name);
    await db.open();
    expect(db.verno).toBe(LATEST_VERSION);
    db.close();

    const after = await rawDump(name);
    expect(Object.keys(after).sort()).toEqual([
      "bills",
      "debts",
      "extraPayments",
      "paySchedule",
      "paymentStatuses",
      "plans",
      "subscriptions",
      "syncRows",
      "syncState",
      "transactions",
      "watchdogDismissals",
    ]);
    for (const table of Object.keys(before)) {
      expect(after[table], table).toEqual(before[table]);
    }
    expect(after.subscriptions).toEqual([]);
  });

  it("keeps the indexes the app queries by", async () => {
    const name = fresh("indexes");
    await makeV3(name, userData);
    const db = new StackedDB(name);
    await db.open();
    const schema = (t: string) => db.table(t).schema;
    expect(schema("plans").primKey.keyPath).toBe("id");
    expect(schema("plans").indexes.map((i) => i.name)).toEqual(["createdAt"]);
    expect(schema("paymentStatuses").primKey.keyPath).toEqual(["planId", "index"]);
    expect(schema("paymentStatuses").indexes.map((i) => i.name)).toEqual(["planId"]);
    expect(schema("extraPayments").indexes.map((i) => i.name)).toEqual(["planId"]);
    expect(schema("subscriptions").primKey.keyPath).toBe("id");
    expect(schema("subscriptions").indexes.map((i) => i.name)).toEqual(["createdAt"]);
    // The queries the app runs still work on the upgraded data.
    expect(await db.paymentStatuses.where("planId").equals("plan-apple").count()).toBe(10);
    expect(await db.extraPayments.where("planId").equals("plan-zara").count()).toBe(1);
    expect((await db.plans.orderBy("createdAt").first())?.id).toBe("plan-apple");
    db.close();
  });

  it("reads back every plan, status, extra payment and the pay schedule unchanged", async () => {
    const name = fresh("read");
    await makeV3(name, userData);
    const db = new StackedDB(name);
    const data = await readAllData(db);
    expect(byKey(data.plans, (p) => p.id)).toEqual(byKey(plans, (p) => p.id));
    expect(byKey(data.paymentStatuses, (s) => `${s.planId}:${s.index}`)).toEqual(
      byKey(statuses, (s) => `${s.planId}:${s.index}`),
    );
    expect(data.extraPayments).toEqual(byKey(extras, (e) => e.id));
    expect(data.paySchedule).toEqual(paySchedule);
    expect(data.subscriptions).toEqual([]);
    db.close();
  });

  it("works out exactly the same payments as before, extra payments included", async () => {
    const name = fresh("payments");
    await makeV3(name, userData);
    const before = appPayments(userData);
    const db = new StackedDB(name);
    const after = appPayments(await readAllData(db));
    expect(after).toEqual(before);
    // Spot checks against what the app showed on v3.
    expect(after["plan-nike"].map((p) => p.status)).toEqual([
      "paid",
      "missed",
      "upcoming",
      "upcoming",
    ]);
    expect(after["plan-ikea"].every((p) => p.status === "paid")).toBe(true);
    expect(after["plan-zara"][3]).toMatchObject({ status: "paid", amountCents: 0 });
    db.close();
  });

  it("is safe to open again, and leaves the subscriptions store empty until used", async () => {
    const name = fresh("reopen");
    await makeV3(name, userData);
    const first = new StackedDB(name);
    await first.open();
    first.close();
    const dump = await rawDump(name);
    const second = new StackedDB(name);
    await second.open();
    expect(second.verno).toBe(LATEST_VERSION);
    expect(await second.subscriptions.count()).toBe(0);
    second.close();
    expect(await rawDump(name)).toEqual(dump);
  });

  it("doesn't touch settings kept outside the database", async () => {
    // Theme and the sample-data flag live in localStorage; the pay schedule
    // (above) is the only setting in IndexedDB.
    const { storage, map } = memoryStorage({ [THEME_KEY]: "dark" });
    const snapshot = new Map(map);
    const name = fresh("settings");
    await makeV3(name, userData);
    const db = new StackedDB(name);
    await db.open();
    db.close();
    expect(map).toEqual(snapshot);
    expect(readThemePreference(storage)).toBe("dark");
    expect(isDemoMode(storage)).toBe(false);
  });

  it("also upgrades databases left on v1 or v2", async () => {
    for (const version of [1, 2] as const) {
      const name = fresh(`v${version}`);
      const old = oldSchema(name, version);
      await old.open();
      await old.table("plans").bulkAdd(plans);
      await old.table("paymentStatuses").bulkAdd(statuses);
      if (version === 2) {
        await old.table("paySchedule").put({ id: PAY_SCHEDULE_ID, ...paySchedule });
      }
      old.close();

      const db = new StackedDB(name);
      const data = await readAllData(db);
      expect(db.verno).toBe(LATEST_VERSION);
      expect(byKey(data.plans, (p) => p.id)).toEqual(byKey(plans, (p) => p.id));
      expect(data.paymentStatuses).toHaveLength(statuses.length);
      expect(data.extraPayments).toEqual([]);
      expect(data.paySchedule).toEqual(version === 2 ? paySchedule : null);
      expect(data.subscriptions).toEqual([]);
      db.close();
    }
  });
});

// ---------------------------------------------------------------------------
// Backups
// ---------------------------------------------------------------------------

describe("backups across the upgrade", () => {
  /** A file exactly as main's Export makes it: no subscriptions key. */
  const oldBackupFile = JSON.stringify(
    {
      app: "stacked",
      version: 1,
      exportedAt: "2026-11-30T21:14:03.551Z",
      plans,
      paymentStatuses: statuses,
      extraPayments: extras,
      paySchedule,
    },
    null,
    2,
  );

  it("imports an old backup with no subscriptions", async () => {
    expect(oldBackupFile).not.toContain("subscriptions");
    const parsed = parseBackup(oldBackupFile);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.summary).toEqual({
      planCount: plans.length,
      subscriptionCount: 0,
      transactionCount: 0,
      hasPaySchedule: true,
      exportedOn: "2026-11-30",
    });

    const db = new StackedDB(fresh("old-backup"));
    await replaceAllData(parsed.data, db);
    const data = await readAllData(db);
    expect(byKey(data.plans, (p) => p.id)).toEqual(byKey(plans, (p) => p.id));
    expect(data.paymentStatuses).toHaveLength(statuses.length);
    expect(data.extraPayments).toEqual(byKey(extras, (e) => e.id));
    expect(data.paySchedule).toEqual(paySchedule);
    expect(data.subscriptions).toEqual([]);
    expect(appPayments(data)).toEqual(appPayments(userData));
    db.close();
  });

  it("imports a backup from before extra payments existed", async () => {
    const parsed = parseBackup(
      JSON.stringify({
        app: "stacked",
        version: 1,
        exportedAt: "2026-06-01T10:00:00.000Z",
        plans,
        paymentStatuses: statuses,
        paySchedule: null,
      }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const db = new StackedDB(fresh("older-backup"));
    await replaceAllData(parsed.data, db);
    const data = await readAllData(db);
    expect(data.plans).toHaveLength(plans.length);
    expect(data.extraPayments).toEqual([]);
    expect(data.paySchedule).toBeNull();
    expect(data.subscriptions).toEqual([]);
    db.close();
  });

  it("restores an old backup over subscriptions without touching them", async () => {
    const db = new StackedDB(fresh("old-over-new"));
    await replaceAllData({ ...userData, subscriptions }, db);
    const parsed = parseBackup(oldBackupFile);
    if (!parsed.ok) throw new Error(parsed.error);
    await replaceAllData(parsed.data, db);
    expect(byKey((await readAllData(db)).subscriptions!, (s) => s.id)).toEqual(
      byKey(subscriptions, (s) => s.id),
    );
    db.close();
  });

  it("exports and re-imports subscriptions exactly, alongside everything else", async () => {
    const source = new StackedDB(fresh("export"));
    await replaceAllData({ ...userData, subscriptions }, source);
    const exported = await readAllData(source);
    const file = serializeBackup(buildBackupFile(exported, "2026-12-03T17:00:00.000Z"));

    const parsed = parseBackup(file);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.summary.subscriptionCount).toBe(subscriptions.length);
    expect(parsed.data).toEqual(exported);

    const target = new StackedDB(fresh("import"));
    await replaceAllData(parsed.data, target);
    const imported = await readAllData(target);
    expect(imported).toEqual(exported);
    expect(byKey(imported.subscriptions!, (s) => s.id)).toEqual(
      byKey(subscriptions, (s) => s.id),
    );
    // Price history, trial end, notes and cancelled status all survive.
    const spotify = imported.subscriptions!.find((s) => s.id === "sub-spotify")!;
    expect(spotify.priceHistory).toHaveLength(2);
    expect(spotify.notes).toBe("Family plan");
    expect(imported.subscriptions!.find((s) => s.id === "sub-disney")).toMatchObject({
      isTrial: true,
      trialEndsOn: "2026-12-06",
      priceAfterTrial: 1399,
    });
    // A second round trip changes nothing.
    const again = parseBackup(
      serializeBackup(buildBackupFile(imported, "2026-12-03T17:05:00.000Z")),
    );
    if (!again.ok) throw new Error(again.error);
    expect(again.data).toEqual(imported);
    source.close();
    target.close();
  });
});

// ---------------------------------------------------------------------------
// Sample mode
// ---------------------------------------------------------------------------

describe("sample mode across the upgrade", () => {
  /** v3's sample data: today's, without the subscriptions v3 didn't have. */
  function v3SampleData(): BackupData {
    const data = buildDemoData(TODAY);
    delete data.subscriptions;
    return data;
  }

  it("keeps a user who was viewing sample data in sample mode, with their own data untouched", async () => {
    const real = fresh("real");
    const demo = fresh("demo");
    await makeV3(real, userData);
    await makeV3(demo, v3SampleData());
    const { storage } = memoryStorage({ [DEMO_FLAG_KEY]: "1", [THEME_KEY]: "light" });
    const realBefore = await rawDump(real);

    // The app opens the demo database (the flag is on) with the v4 schema.
    expect(isDemoMode(storage)).toBe(true);
    const demoDb = new StackedDB(demo);
    const shown = await readAllData(demoDb);
    expect(demoDb.verno).toBe(LATEST_VERSION);
    expect(shown.plans.map((p) => p.id).sort()).toEqual(
      v3SampleData().plans.map((p) => p.id).sort(),
    );
    expect(shown.subscriptions).toEqual([]);
    // The real database isn't opened while in sample mode.
    expect(await rawDump(real)).toEqual(realBefore);

    // Exit sample data: the flag goes, the demo database is deleted.
    await exitDemo(demoDb, storage);
    expect(isDemoMode(storage)).toBe(false);
    expect(await Dexie.exists(demo)).toBe(false);
    expect(readThemePreference(storage)).toBe("light");

    // Back on real data: everything as it was, now on v4.
    const realDb = new StackedDB(real);
    const data = await readAllData(realDb);
    expect(realDb.verno).toBe(LATEST_VERSION);
    expect(appPayments(data)).toEqual(appPayments(userData));
    expect(data.paySchedule).toEqual(paySchedule);
    expect(data.subscriptions).toEqual([]);
    realDb.close();
  });

  it("enters sample mode on an upgraded database, then exits leaving real data alone", async () => {
    const real = fresh("real2");
    const demo = fresh("demo2");
    await makeV3(real, userData);
    const realDb = new StackedDB(real);
    await realDb.open(); // upgraded by a normal visit first
    realDb.close();
    const realBefore = await rawDump(real);
    const { storage } = memoryStorage();

    const demoDb = new StackedDB(demo);
    await enterDemo(TODAY, demoDb, storage);
    expect(isDemoMode(storage)).toBe(true);
    const sample = await readAllData(demoDb);
    expect(sample.plans.length).toBeGreaterThan(0);
    expect(sample.subscriptions).toHaveLength(6);
    expect(sample.plans.every((p) => p.id.startsWith("demo-"))).toBe(true);
    expect(await rawDump(real)).toEqual(realBefore);

    await exitDemo(demoDb, storage);
    expect(isDemoMode(storage)).toBe(false);
    expect(await Dexie.exists(demo)).toBe(false);
    // No sample plan or subscription leaked into the real database.
    expect(await rawDump(real)).toEqual(realBefore);
    const back = await readAllData(new StackedDB(real));
    expect(back.plans.some((p) => p.id.startsWith("demo-"))).toBe(false);
    expect(back.subscriptions).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Import: subscriptions are kept or replaced by whether the file has them
// ---------------------------------------------------------------------------

describe("importing keeps or replaces subscriptions", () => {
  /** A smaller, different set of data, as in a backup from another day. */
  const nike = planById("plan-nike");
  const backupData: BackupData = {
    plans: [nike],
    paymentStatuses: ownStatuses(nike.id),
    extraPayments: [],
    paySchedule: { frequency: "weekly", nextPayDate: "2026-12-05", netPayCents: 61000 },
  };

  async function storeWithEverything(label: string) {
    const name = fresh(label);
    const db = new StackedDB(name);
    await replaceAllData({ ...userData, subscriptions }, db);
    return { name, db, current: await readAllData(db) };
  }

  it("a backup with no subscriptions section replaces everything else and keeps subscriptions exactly", async () => {
    const { name, db, current } = await storeWithEverything("keep");
    const subsBefore = (await rawDump(name)).subscriptions;

    const file = JSON.stringify({
      app: "stacked",
      version: 1,
      exportedAt: "2026-10-01T09:00:00.000Z",
      ...backupData,
    });
    const parsed = parseBackup(file);
    if (!parsed.ok) throw new Error(parsed.error);
    await replaceAllData(parsed.data, db);

    const after = await readAllData(db);
    expect(after.plans).toEqual([nike]);
    expect(after.paymentStatuses).toEqual(ownStatuses(nike.id));
    expect(after.extraPayments).toEqual([]);
    expect(after.paySchedule).toEqual(backupData.paySchedule);
    expect((await rawDump(name)).subscriptions).toEqual(subsBefore);

    // Undo (what the toast runs) puts back exactly what was there.
    await replaceAllData(current, db);
    expect(await readAllData(db)).toEqual(current);
    db.close();
  });

  it("a backup with a subscriptions section replaces them along with the rest", async () => {
    const { db, current } = await storeWithEverything("replace");
    const theirs: Subscription[] = [
      {
        id: "sub-gym",
        name: "PureGym",
        priceCents: 2499,
        cycle: "monthly",
        nextRenewal: "2026-12-10",
        status: "active",
        isTrial: false,
        category: "fitness",
        priceHistory: [{ date: "2026-06-10", priceCents: 2499 }],
        createdAt: "2026-06-10T12:00:00.000Z",
      },
    ];
    const parsed = parseBackup(
      serializeBackup(
        buildBackupFile({ ...backupData, subscriptions: theirs }, "2026-10-01T09:00:00.000Z"),
      ),
    );
    if (!parsed.ok) throw new Error(parsed.error);
    await replaceAllData(parsed.data, db);

    const after = await readAllData(db);
    expect(after.plans).toEqual([nike]);
    expect(after.paySchedule).toEqual(backupData.paySchedule);
    expect(after.subscriptions).toEqual(theirs);

    // An empty section is still a section: it clears them.
    const empty = parseBackup(
      serializeBackup(
        buildBackupFile({ ...backupData, subscriptions: [] }, "2026-10-01T09:00:00.000Z"),
      ),
    );
    if (!empty.ok) throw new Error(empty.error);
    await replaceAllData(empty.data, db);
    expect((await readAllData(db)).subscriptions).toEqual([]);

    await replaceAllData(current, db);
    expect(await readAllData(db)).toEqual(current);
    db.close();
  });
});
