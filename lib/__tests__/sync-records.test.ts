import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import { DEMO_DB_NAME, demoDatabase, StackedDB } from "@/lib/db";
import { buildDemoData } from "@/lib/demo";
import { putSubscription, readAllData, replaceAllData } from "@/lib/repo";
import {
  jsonOf,
  keyOf,
  readRecord,
  readRecords,
  RECORD_TYPES,
  splitKey,
  syncedTables,
  type SyncRecord,
  toSend,
  writeRecords,
} from "@/lib/sync-records";
import type { ExtraPayment, StoredSubscription } from "@/lib/types";

const TODAY = "2026-12-24";
const names: string[] = [];
let n = 0;
const open = () => {
  const name = `sync-records-${n++}`;
  names.push(name);
  return new StackedDB(name);
};
afterEach(async () => {
  for (const name of names.splice(0)) await Dexie.delete(name);
});

const sample = buildDemoData(TODAY);
const extra: ExtraPayment = {
  id: "extra-1",
  planId: sample.plans[0].id,
  kind: "extra",
  amountCents: 1000,
  date: "2026-12-10",
  allocations: [{ index: 3, cents: 1000 }],
  createdAt: "2026-12-10T09:00:00.000Z",
};
const everything = { ...sample, extraPayments: [...(sample.extraPayments ?? []), extra] };

/** What another device gets for a record: through JSON, as it's sent. */
const arrive = (record: SyncRecord) =>
  readRecord(record.type, JSON.parse(JSON.stringify(toSend(keyOf(record), jsonOf(record)))));

describe("what syncs", () => {
  it("every table is either synced or one of the few that deliberately aren't", () => {
    const db = open();
    const synced = syncedTables(db).map((t) => t.name);
    expect(new Set(synced).size).toBe(RECORD_TYPES.length);
    // Adding a table to the database fails here until someone decides.
    expect(db.tables.map((t) => t.name).sort()).toEqual(
      [...synced, "syncRows", "syncState", "transactions", "watchdogDismissals"].sort(),
    );
    db.close();
  });

  it("imported transactions and the findings marked normal are never read for it", async () => {
    const db = open();
    await db.transactions.put({ id: "t", date: TODAY, description: "PRIVATE SHOP" } as never);
    await db.watchdogDismissals.put({ id: "fee:private", dismissedAt: "2026-12-24T00:00:00.000Z" });
    expect(await readRecords(db)).toEqual([]);
    db.close();
  });

  it("sample data is refused", async () => {
    const demo = demoDatabase();
    names.push(DEMO_DB_NAME);
    await replaceAllData(sample, demo);
    await expect(readRecords(demo)).rejects.toThrow("Sample data never syncs.");
  });

  it("the server's check on types allows every one", () => {
    for (const type of RECORD_TYPES) expect(type).toMatch(/^[a-z_]{1,32}$/);
  });
});

describe("a round trip to another device", () => {
  it("everything a person can store arrives as it was", async () => {
    const from = open();
    const to = open();
    await replaceAllData(everything, from);
    const records = await readRecords(from);
    // One of each kind at least, or this proves less than it looks.
    expect(new Set(records.map((r) => r.type))).toEqual(new Set(RECORD_TYPES));
    const arrived = records.map(arrive);
    expect(arrived.every((r) => r !== undefined)).toBe(true);
    await writeRecords(to, arrived as SyncRecord[]);
    expect(await readAllData(to)).toEqual(await readAllData(from));
    // And back: the copy there would send exactly the same text.
    const copies = new Map((await readRecords(to)).map((r) => [keyOf(r), jsonOf(r)]));
    for (const r of records) expect(copies.get(keyOf(r)), keyOf(r)).toBe(jsonOf(r));
    from.close();
    to.close();
  });

  it("deletes arrive, for ids made of two parts too", async () => {
    const db = open();
    await replaceAllData(everything, db);
    const records = await readRecords(db);
    const gone = records.map((r) => arrive({ ...r, row: null })!);
    expect(gone.every((r) => r.row === null)).toBe(true);
    await writeRecords(db, gone);
    expect(await readRecords(db)).toEqual([]);
    db.close();
  });

  it("a subscription stored the old way is sent the new way, and isn't seen as an edit", async () => {
    const db = open();
    const old = {
      id: "s1",
      name: "Max",
      priceCents: 1699,
      cycle: "monthly",
      nextRenewal: "2026-12-20",
      status: "active",
      category: "streaming",
      trialEndsOn: "2026-12-20",
      priceHistory: [{ date: "2026-12-06", priceCents: 1699 }],
      createdAt: "2026-12-06T12:00:00.000Z",
    } as unknown as StoredSubscription;
    await db.subscriptions.put(old);
    const [record] = await readRecords(db);
    const sent = arrive(record)!;
    expect(jsonOf(sent)).toBe(jsonOf(record));
    await putSubscription(sent.row as never, db);
    expect(jsonOf((await readRecords(db))[0])).toBe(jsonOf(record));
    db.close();
  });
});

describe("comparing", () => {
  it("rows read the same as they did in the first version that synced", () => {
    // If this fails, read the note on jsonOf before changing what's here.
    const at = "2026-12-01T12:00:00.000Z";
    const rows: [SyncRecord["type"], object, string][] = [
      [
        "subscription",
        { id: "s", name: "Max", priceCents: 1699, cycle: "monthly", nextRenewal: "2026-12-20", status: "trial", trialEnd: "2026-12-20", category: "streaming", priceHistory: [{ date: "2026-12-06", priceCents: 1699 }], createdAt: at },
        `{"category":"streaming","createdAt":"${at}","cycle":"monthly","id":"s","isTrial":true,"name":"Max","nextRenewal":"2026-12-20","priceAfterTrial":1699,"priceCents":1699,"priceHistory":[{"date":"2026-12-06","priceCents":1699}],"status":"active","trialEndsOn":"2026-12-20"}`,
      ],
      [
        "subscription",
        { id: "s", name: "Max", priceCents: 1699, cycle: "monthly", nextRenewal: "2026-12-20", status: "active", category: "streaming", priceHistory: [], createdAt: at },
        `{"category":"streaming","createdAt":"${at}","cycle":"monthly","id":"s","isTrial":false,"name":"Max","nextRenewal":"2026-12-20","priceCents":1699,"priceHistory":[],"status":"active"}`,
      ],
      ["payment", { planId: "p", index: 2, status: "paid", paidAt: TODAY }, `{"index":2,"paidAt":"${TODAY}","planId":"p","status":"paid"}`],
      ["pay_schedule", { id: "default", frequency: "weekly", nextPayDate: TODAY, netPayCents: 1 }, `{"frequency":"weekly","id":"default","netPayCents":1,"nextPayDate":"${TODAY}"}`],
    ];
    for (const [type, row, text] of rows) expect(jsonOf({ type, row })).toBe(text);
  });

  it("the order of fields doesn't matter, their values do", () => {
    const plan = sample.plans[0];
    const shuffled = Object.fromEntries(Object.entries(plan).reverse());
    const json = jsonOf({ type: "plan", row: plan });
    expect(jsonOf({ type: "plan", row: shuffled })).toBe(json);
    expect(jsonOf({ type: "plan", row: { ...plan, notes: undefined } })).toBe(json);
    expect(jsonOf({ type: "plan", row: { ...plan, purchaseCents: plan.purchaseCents + 1 } })).not.toBe(json);
    const a = { ...extra, allocations: [{ index: 3, cents: 1000 }] };
    const b = { ...extra, allocations: [{ cents: 1000, index: 3 }] };
    expect(jsonOf({ type: "extra_payment", row: a })).toBe(jsonOf({ type: "extra_payment", row: b }));
  });

  it("the order of a list does", () => {
    const two = [{ index: 3, cents: 400 }, { index: 2, cents: 600 }];
    expect(jsonOf({ type: "extra_payment", row: { ...extra, allocations: two } })).not.toBe(
      jsonOf({ type: "extra_payment", row: { ...extra, allocations: [...two].reverse() } }),
    );
  });

  it("names survive any id", () => {
    for (const id of ["a", "a:b", "a#1", "#", ":", "plan:x"]) {
      expect(splitKey(keyOf({ type: "extra_payment", id }))).toEqual({ type: "extra_payment", id });
    }
  });
});

describe("what arrives is checked", () => {
  const plan = sample.plans[0];
  const value = (row: object, id: unknown = plan.id) => ({ id, value: row });

  it("takes a good one, and leaves out properties it doesn't know", () => {
    expect(readRecord("plan", value(plan))).toEqual({ type: "plan", id: plan.id, row: plan });
    expect(readRecord("plan", value({ ...plan, junk: "<script>" }))).toEqual({ type: "plan", id: plan.id, row: plan });
  });

  it("refuses anything else, without throwing", () => {
    const bad: [string, unknown][] = [
      ["plan", undefined],
      ["plan", null],
      ["plan", "text"],
      ["plan", []],
      ["plan", {}],
      ["plan", { value: plan }],
      ["plan", { id: "", value: null }],
      ["plan", { id: 5, value: null }],
      ["plan", { id: plan.id }],
      ["plan", value([])],
      ["plan", value({})],
      ["plan", value({ ...plan, purchaseCents: 1.5 })],
      ["plan", value({ ...plan, purchaseCents: "100" })],
      ["plan", value({ ...plan, installmentCount: 1e9 })],
      ["plan", value({ ...plan, startDate: "2026-02-30" })],
      ["plan", value({ ...plan, provider: "nobody" })],
      // Filed under another record's name.
      ["plan", value(plan, "someone-else")],
      ["payment", value({ planId: "p", index: 0, status: "paid", paidAt: TODAY }, "p#1")],
      ["payment", value({ planId: "p", index: -1, status: "missed" }, "p#-1")],
      ["payment", value({ index: 0, status: "missed" }, "undefined#0")],
      ["payment", value({ planId: "p", index: 0, status: "late" }, "p#0")],
      ["pay_schedule", value({ frequency: "biweekly", nextPayDate: TODAY, netPayCents: 0 }, "default")],
      ["pay_schedule", value(sample.paySchedule!, "another")],
      // Kinds this version doesn't know, and names every object has.
      ["goal", { id: "g", value: { id: "g" } }],
      ["constructor", { id: "g", value: null }],
      ["__proto__", { id: "g", value: null }],
      ["toString", { id: "g", value: { id: "g" } }],
      ["", { id: "g", value: null }],
    ];
    for (const [type, sent] of bad) {
      expect(readRecord(type, sent), `${type} ${JSON.stringify(sent)}`).toBeUndefined();
    }
  });

  it("a payment is taken before its plan has arrived", () => {
    const paid = { planId: "later", index: 2, status: "paid", paidAt: TODAY };
    expect(readRecord("payment", { id: "later#2", value: paid })?.row).toEqual(paid);
    expect(readRecord("extra_payment", { id: extra.id, value: { ...extra, planId: "later" } })?.row).toEqual({ ...extra, planId: "later" });
  });
});
