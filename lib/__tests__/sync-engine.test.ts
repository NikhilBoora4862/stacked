import "fake-indexeddb/auto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { changePassphrase, createKeys, recordId, replaceRecoveryKey, sealRecord, unlock } from "@/lib/crypto";
import { demoDatabase } from "@/lib/db";
import { buildDemoData } from "@/lib/demo";
import * as repo from "@/lib/repo";
import { download, type ProblemKind, sync, SyncProblem } from "@/lib/sync-engine";
import { readState, StoppedError, unsent } from "@/lib/sync-local";
import { connect } from "@/lib/sync-remote";
import type { Bill, Plan } from "@/lib/types";
import { closeDevices, Device } from "./support/device";
import { openSyncDb, type SyncDb } from "./support/sync-db";

/*
 * Whole devices syncing with each other: the app's own code, the real
 * supabase-js, the real SQL in a real Postgres, and a connection that can be
 * cut. Not Supabase itself: its web server is a stand-in (support/).
 */

let server: SyncDb;
beforeAll(async () => {
  server = await openSyncDb();
});
afterEach(closeDevices);
afterAll(() => server.pg.close());

const PASSPHRASE = "orbit lantern pickle granite";
let clock = Date.UTC(2026, 11, 24, 12);
/** Time moves on a little each time anyone looks. */
const tick = () => (clock += 7);

const device = (userId: string, name: string) => new Device(server, userId, name, tick);

/** Two devices on one account, both already syncing. */
async function pair() {
  const userId = await server.addUser();
  const a = device(userId, "a");
  const b = device(userId, "b");
  await a.setUp(PASSPHRASE);
  await a.sync();
  await b.join(a.key);
  await b.sync();
  return { userId, a, b };
}

const bill = (id: string, name = id): Bill => ({
  id,
  name,
  amountCents: 1000,
  frequency: "monthly",
  dueDate: "2026-12-31",
  category: "utilities",
  createdAt: "2026-12-20T12:00:00.000Z",
});
const plan = (id: string, patch: Partial<Plan> = {}): Plan => ({
  id,
  provider: "afterpay",
  merchant: "Nike",
  purchaseCents: 14000,
  planType: "pay_in_4",
  startDate: "2026-12-01",
  installmentCount: 4,
  firstPaymentAtPurchase: true,
  createdAt: "2026-12-01T12:00:00.000Z",
  ...patch,
});
const billNames = async (d: Device) => (await d.db.bills.toArray()).map((b) => b.name).sort();

const rows = async (userId: string) =>
  (
    await server.pg.query<{ id: string; type: string; deleted: boolean; seq: number; updated_at: number; iv: string; data: string }>(
      "select * from public.sync_records where user_id = $1 order by seq",
      [userId],
    )
  ).rows;

const problem = async (work: Promise<unknown>): Promise<SyncProblem> => {
  const error = await work.then(
    () => new Error("nothing went wrong"),
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(SyncProblem);
  return error as SyncProblem;
};

describe("two devices", () => {
  it("what's added on one shows up on the other", async () => {
    const { a, b } = await pair();
    await repo.addPlan(plan("p"), a.db);
    await repo.setPaymentStatus("p", 0, "paid", a.db, "2026-12-01");
    await repo.savePaySchedule({ frequency: "biweekly", nextPayDate: "2026-12-31", netPayCents: 100000 }, a.db);
    await a.sync();
    await b.sync();
    expect(await b.data()).toEqual(await a.data());
    expect((await b.data()).plans).toEqual([plan("p")]);
    expect((await b.data()).paymentStatuses).toHaveLength(1);
  });

  it("what's deleted on one goes on the other, with everything that belonged to it", async () => {
    const { a, b } = await pair();
    await repo.addPlan(plan("p"), a.db);
    await repo.setPaymentStatus("p", 0, "paid", a.db, "2026-12-01");
    await a.sync();
    await b.sync();
    await repo.deletePlan("p", b.db);
    await b.sync();
    await a.sync();
    expect((await a.data()).plans).toEqual([]);
    expect((await a.data()).paymentStatuses).toEqual([]);
  });

  it("everything the app can store gets across", async () => {
    const { a, b } = await pair();
    await repo.replaceAllData(buildDemoData("2026-12-24"), a.db);
    await a.sync();
    await b.sync();
    const there = await b.data();
    expect(there).toEqual(await a.data());
    expect(there.plans.length).toBeGreaterThan(3);
    expect(there.debts.length).toBeGreaterThan(0);
  });

  it("both edited offline: the later edit wins on both, whoever connects first", async () => {
    for (const first of ["a", "b"] as const) {
      const { a, b } = await pair();
      await repo.putBill(bill("x", "Start"), a.db);
      await a.sync();
      await b.sync();
      await repo.putBill(bill("x", "Earlier, on A"), a.db);
      await a.edited();
      await repo.putBill(bill("x", "Later, on B"), b.db);
      await b.edited();
      const order = first === "a" ? [a, b, a] : [b, a, b];
      for (const d of order) await d.sync();
      expect(await billNames(a), first).toEqual(["Later, on B"]);
      expect(await billNames(b), first).toEqual(["Later, on B"]);
    }
  });

  it("deleted on one and then edited on the other: it stays, on both", async () => {
    const { a, b } = await pair();
    await repo.putBill(bill("x"), a.db);
    await a.sync();
    await b.sync();
    await repo.deleteBill("x", a.db);
    await a.edited();
    await repo.putBill(bill("x", "Still needed"), b.db);
    await b.edited();
    for (const d of [b, a, b]) await d.sync();
    expect(await billNames(a)).toEqual(["Still needed"]);
    expect(await billNames(b)).toEqual(["Still needed"]);
  });

  it("different things edited offline are all kept", async () => {
    const { a, b } = await pair();
    await repo.putBill(bill("x"), a.db);
    await repo.putBill(bill("y"), b.db);
    await a.sync();
    await b.sync();
    await a.sync();
    expect(await billNames(a)).toEqual(["x", "y"]);
    expect(await billNames(b)).toEqual(["x", "y"]);
  });

  it("a payment marked on one after its plan was deleted on the other doesn't linger", async () => {
    const { userId, a, b } = await pair();
    await repo.addPlan(plan("p"), a.db);
    await a.sync();
    await b.sync();
    await repo.deletePlan("p", a.db);
    await a.edited();
    await repo.setPaymentStatus("p", 1, "paid", b.db, "2026-12-15");
    await b.edited();
    for (const d of [a, b, a]) await d.sync();
    for (const d of [a, b]) {
      expect(await d.data()).toMatchObject({ plans: [], paymentStatuses: [] });
      expect(await unsent(d.db)).toEqual([]);
    }
    expect((await rows(userId)).every((r) => r.deleted)).toBe(true);
  });

  it("a server that keeps a plan back can't get its payments deleted", async () => {
    const { userId, a, b } = await pair();
    await repo.addPlan(plan("p"), a.db);
    await repo.setPaymentStatus("p", 0, "paid", a.db, "2026-12-01");
    await a.sync();
    // B is given everything but the plan, and told that's all there is.
    b.fault = () => (answer) => {
      const found: unknown = JSON.parse(answer.body || "null");
      if (!Array.isArray(found)) return answer;
      return { ...answer, body: JSON.stringify(found.filter((row: { type?: string }) => row.type !== "plan")) };
    };
    await b.sync();
    expect(await b.data()).toMatchObject({ plans: [], paymentStatuses: [{ planId: "p", index: 0 }] });
    expect(await unsent(b.db)).toEqual([]);
    expect((await rows(userId)).some((r) => r.deleted)).toBe(false);
    b.fault = () => "ok";
    for (const d of [a, b, a]) await d.sync();
    expect(await a.data()).toMatchObject({ plans: [{ id: "p" }], paymentStatuses: [{ planId: "p", index: 0 }] });
  });

  it("undoing an import doesn't take what the other device added with it", async () => {
    const { a, b } = await pair();
    await repo.putBill(bill("mine"), a.db);
    await a.sync();
    await b.sync();
    // Waiting to come in when the import, a few seconds later, makes A sync.
    await repo.putBill(bill("from B"), b.db);
    await b.sync();
    const undo = await repo.replaceAllData(
      { plans: [], paymentStatuses: [], paySchedule: null, bills: [bill("imported")] },
      a.db,
    );
    await a.sync();
    expect(await billNames(a)).toEqual(["from B", "imported"]);
    await undo();
    for (const d of [a, b, a]) await d.sync();
    expect(await billNames(a)).toEqual(["from B", "mine"]);
    expect(await billNames(b)).toEqual(["from B", "mine"]);
  });

  it("changed on both while one of them was in the middle of syncing", async () => {
    const { a, b } = await pair();
    await repo.putBill(bill("x", "Earlier, on B"), b.db);
    await b.edited();
    // After B has read, and just before what it sends gets there: a later one from A.
    b.interrupt(({ method }) => method === "POST", async () => {
      await repo.putBill(bill("x", "Later, on A"), a.db);
      await a.sync();
    });
    await b.sync();
    expect(await billNames(b)).toEqual(["Later, on A"]);
    await a.sync();
    expect(await billNames(a)).toEqual(["Later, on A"]);
  });

  it("a plan deleted in the middle of the other's sync takes its payments with it there too", async () => {
    const { a, b } = await pair();
    await repo.addPlan(plan("p"), a.db);
    await a.sync();
    await b.sync();
    await repo.setPaymentStatus("p", 1, "paid", b.db, "2026-12-15");
    b.interrupt(({ method }) => method === "POST", async () => {
      await repo.deletePlan("p", a.db);
      await a.sync();
    });
    await b.sync();
    expect(await b.data()).toMatchObject({ plans: [], paymentStatuses: [] });
    expect(await unsent(b.db)).toEqual([]);
  });

  it("a second sync with nothing new sends nothing", async () => {
    const { a } = await pair();
    await repo.putBill(bill("x"), a.db);
    await a.sync();
    await a.sync();
    a.sent.length = 0;
    await a.sync();
    expect(a.sent.map((s) => s.method)).toEqual(["GET", "GET"]);
  });
});

describe("clocks that are wrong", () => {
  const YEAR = 365 * 24 * 3600 * 1000;

  it("a device never misses a change because another one's clock is off", async () => {
    for (const off of [-YEAR, YEAR]) {
      const { a, b } = await pair();
      a.clockOff = off;
      for (let i = 0; i < 3; i++) {
        await repo.putBill(bill(`from a ${i}`), a.db);
        await repo.putBill(bill(`from b ${i}`), b.db);
        await a.sync();
        await b.sync();
      }
      await a.sync();
      expect(await billNames(a)).toHaveLength(6);
      expect(await billNames(b)).toEqual(await billNames(a));
    }
  });

  it("an edit made after seeing the other's wins, whatever the clocks say", async () => {
    const { a, b } = await pair();
    a.clockOff = YEAR;
    b.clockOff = -YEAR;
    await repo.putBill(bill("x", "A, a year ahead"), a.db);
    await a.sync();
    await b.sync();
    await repo.putBill(bill("x", "B, seen and changed"), b.db);
    await b.sync();
    await a.sync();
    expect(await billNames(a)).toEqual(["B, seen and changed"]);
    await repo.deleteBill("x", b.db);
    await b.sync();
    await a.sync();
    expect(await billNames(a)).toEqual([]);
  });
});

describe("a connection that drops", () => {
  it("an edit made offline keeps the time it was made, not the time it was sent", async () => {
    const { a, b } = await pair();
    await repo.putBill(bill("x", "First, on A, offline"), a.db);
    a.fault = () => "lost";
    await problem(a.sync());
    const [noted] = await unsent(a.db);
    await repo.putBill(bill("x", "Second, on B"), b.db);
    await b.sync();
    a.fault = () => "ok";
    await a.sync();
    expect(await billNames(a)).toEqual(["Second, on B"]);
    expect((await a.db.syncRows.get("bill:x"))!.updatedAt).toBeGreaterThan(noted.updatedAt);
  });

  it("an answer that gets lost: the record is sent again, and is there once", async () => {
    const { userId, a, b } = await pair();
    await repo.putBill(bill("x"), a.db);
    a.fault = ({ method }) => (method === "POST" ? "unanswered" : "ok");
    expect((await problem(a.sync())).kind).toBe("offline");
    expect(await rows(userId)).toHaveLength(1);
    expect(await unsent(a.db)).toHaveLength(1);
    a.fault = () => "ok";
    await a.sync();
    expect(await rows(userId)).toHaveLength(1);
    expect(await unsent(a.db)).toEqual([]);
    await b.sync();
    expect(await billNames(b)).toEqual(["x"]);
  });

  it("2,000 records, with the connection cut again and again: none lost, none doubled", async () => {
    const userId = await server.addUser();
    const a = device(userId, "a");
    const total = 2000;
    await a.db.bills.bulkPut(Array.from({ length: total }, (_, i) => bill(`bill-${i}`, `Bill ${i}`)));
    await a.setUp(PASSPHRASE);

    /** Lets a few requests through, then cuts the connection, before or after the server has it. */
    const flaky = (d: Device) => {
      let left = 2;
      let cuts = 0;
      d.fault = () => {
        if (left-- > 0) return "ok";
        cuts++;
        left = 2 + (cuts % 3);
        return cuts % 2 === 0 ? "lost" : "unanswered";
      };
      return () => cuts;
    };
    const untilDone = async (d: Device) => {
      for (let tries = 1; tries < 100; tries++) {
        try {
          await d.sync();
          return tries;
        } catch (e) {
          expect(e).toMatchObject({ kind: "offline" });
        }
      }
      throw new Error("never finished");
    };

    const cutsA = flaky(a);
    expect(await untilDone(a)).toBeGreaterThan(3);
    expect(cutsA()).toBeGreaterThan(3);
    const stored = await rows(userId);
    expect(stored).toHaveLength(total);
    expect(new Set(stored.map((r) => r.id)).size).toBe(total);

    const b = device(userId, "b");
    await b.join(a.key);
    // Everything came with joining; now edits on both, over a bad line.
    expect(await b.db.bills.count()).toBe(total);
    await b.db.bills.bulkPut(Array.from({ length: 300 }, (_, i) => bill(`bill-${i}`, `Changed on B ${i}`)));
    await a.db.bills.bulkDelete(Array.from({ length: 300 }, (_, i) => `bill-${i + 1000}`));
    await b.edited();
    await a.edited();
    const cutsB = flaky(b);
    await untilDone(b);
    await untilDone(a);
    await untilDone(b);
    expect(cutsB()).toBeGreaterThan(0);

    const [onA, onB] = [await a.data(), await b.data()];
    expect(onA.bills).toHaveLength(total - 300);
    expect(onB).toEqual(onA);
    expect(onA.bills.filter((x) => x.name.startsWith("Changed on B"))).toHaveLength(300);
    expect(await rows(userId)).toHaveLength(total);
    expect([...(await unsent(a.db)), ...(await unsent(b.db))]).toEqual([]);
  }, 60_000);

  it("reading carries on where it stopped", async () => {
    const userId = await server.addUser();
    const a = device(userId, "a");
    await a.setUp(PASSPHRASE);
    const b = device(userId, "b");
    await b.join(a.key);
    await a.db.bills.bulkPut(Array.from({ length: 1200 }, (_, i) => bill(`bill-${i}`)));
    await a.sync();
    b.sent.length = 0;
    // The key, two pages of 500, then nothing.
    b.fault = (_, i) => (i < 3 ? "ok" : "lost");
    await problem(b.sync());
    expect(await b.db.bills.count()).toBe(1000);
    b.fault = () => "ok";
    b.sent.length = 0;
    await b.sync();
    expect(await b.db.bills.count()).toBe(1200);
    // The key, the last page, and an empty one: not from the start.
    expect(b.sent).toHaveLength(3);
  }, 30_000);
});

describe("joining an account that has data", () => {
  it("reads everything once, and what's edited meanwhile in its latest form", async () => {
    const { userId, a } = await pair();
    await a.db.bills.bulkPut(Array.from({ length: 700 }, (_, i) => bill(`bill-${i}`, "Before")));
    await a.sync();
    const c = device(userId, "c");
    // Between the first page and the second, A changes something from the first.
    let pages = 0;
    c.interrupt(({ url }) => url.includes("sync_records") && ++pages === 2, async () => {
      await a.db.bills.bulkPut([bill("bill-0", "After"), bill("bill-1", "After")]);
      await a.sync();
    });
    await c.join(a.key);
    expect(await c.data()).toEqual(await a.data());
    expect((await billNames(c)).filter((name) => name === "After")).toHaveLength(2);
    // The next sync starts from there.
    c.sent.length = 0;
    await c.sync();
    expect(c.sent).toHaveLength(2);
    expect(await unsent(c.db)).toEqual([]);
  });
});

describe("three devices doing anything at all", () => {
  /** The same "random" numbers every run, so a failure can be repeated. */
  function dice(seed: number) {
    let s = seed;
    return (sides: number) => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return Math.floor((s / 2 ** 32) * sides);
    };
  }

  it.each([1, 2, 3, 4, 5, 6])("end up the same (run %i)", async (seed) => {
    const roll = dice(seed * 7919);
    const userId = await server.addUser();
    const devices = [device(userId, "a"), device(userId, "b"), device(userId, "c")];
    await devices[0].setUp(PASSPHRASE);
    for (const d of devices.slice(1)) await d.join(devices[0].key);
    // Clocks up to an hour out, either way, and connections that fail one time in six.
    for (const d of devices) {
      d.clockOff = roll(7200_000) - 3600_000;
      d.fault = () => (["lost", "unanswered", "paused"] as const)[roll(18)] ?? "ok";
    }

    const act = async (d: Device) => {
      const id = `p${roll(5)}`;
      const has = await d.db.plans.get(id);
      switch (roll(8)) {
        case 0:
        case 1:
          await repo.putBill(bill(`b${roll(6)}`, `${d.name} ${roll(1000)}`), d.db);
          break;
        case 2:
          await repo.deleteBill(`b${roll(6)}`, d.db);
          break;
        case 3:
          if (!has) await repo.addPlan(plan(id, { planType: "monthly", merchant: `${d.name} ${roll(1000)}` }), d.db);
          else await repo.updatePlan({ ...has, installmentCount: 3 + roll(5) }, { clearStatuses: true }, d.db);
          break;
        case 4:
          if (has) await repo.deletePlan(id, d.db);
          break;
        case 5:
        case 6:
          if (has) await repo.setPaymentStatus(id, roll(has.installmentCount), (["paid", "missed", "upcoming"] as const)[roll(3)], d.db, "2026-12-24");
          break;
        default:
          await repo.savePaySchedule({ frequency: "weekly", nextPayDate: "2026-12-31", netPayCents: 1 + roll(100000) }, d.db);
      }
      if (roll(2)) await d.edited();
    };

    for (let step = 0; step < 60; step++) {
      const d = devices[roll(3)];
      await act(d);
      if (roll(3) === 0) await d.sync().catch((e) => expect(e).toBeInstanceOf(SyncProblem));
      // Two at once, now and then.
      if (roll(12) === 0) await Promise.allSettled(devices.map((x) => x.sync()));
    }

    for (const d of devices) d.fault = () => "ok";
    for (let round = 0; round < 3; round++) for (const d of devices) await d.sync();
    const [a, b, c] = await Promise.all(devices.map((d) => d.data()));
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    for (const d of devices) {
      expect(await unsent(d.db)).toEqual([]);
      expect((await readState(d.db))?.unreadable).toBe(0);
    }
    // Every payment has its plan, so a backup made now can be imported.
    const counts = new Map(a.plans.map((p) => [p.id, p.installmentCount]));
    for (const s of a.paymentStatuses) expect(s.index).toBeLessThan(counts.get(s.planId) ?? 0);
    // One row for each record, and what they hold is what the devices show.
    const stored = await rows(userId);
    expect(new Set(stored.map((r) => r.id)).size).toBe(stored.length);
    const fresh = device(userId, "d");
    await fresh.join(devices[0].key);
    expect(await fresh.data()).toEqual(a);
  }, 60_000);
});

describe("what leaves the device", () => {
  it("nothing anyone could read: only ids, types, times and ciphertext", async () => {
    const { userId, a } = await pair();
    const secret = {
      ...bill("bill-id-secret", "Secret clinic"),
      notes: "Private note",
      amountCents: 98765,
      dueDate: "2027-03-14",
    };
    await repo.putBill(secret as Bill, a.db);
    await repo.addPlan(plan("plan-id-secret", { merchant: "Secret shop", purchaseCents: 123456 }), a.db);
    await repo.setPaymentStatus("plan-id-secret", 2, "paid", a.db, "2026-12-29");
    await a.sync();
    await repo.deleteBill("bill-id-secret", a.db);
    await a.sync();

    const everything = a.sent.map((s) => `${s.url} ${s.body}`).join("\n");
    const stored = JSON.stringify(await rows(userId)) + JSON.stringify((await server.pg.query("select * from public.sync_keys")).rows);
    for (const text of [everything, stored]) {
      for (const word of ["secret", "clinic", "shop", "private", "98765", "123456", "2027-03-14", "2026-12-29", "afterpay", "pay_in_4", "utilities", PASSPHRASE, "orbit"]) {
        expect(text.toLowerCase(), word).not.toContain(word);
      }
    }
    // And the whole list of what a record is made of.
    const posted = a.sent.filter((s) => s.method === "POST" && s.url.includes("sync_records")).flatMap((s) => JSON.parse(s.body) as object[]);
    expect(posted.length).toBe(4);
    for (const row of posted) {
      expect(Object.keys(row).sort()).toEqual(["data", "deleted", "id", "iv", "key_id", "type", "updated_at", "user_id"]);
    }
    // A fresh IV every time, even for the same record.
    expect(new Set(posted.map((r) => (r as { iv: string }).iv)).size).toBe(4);
  });

  it("imported transactions and findings marked normal stay behind", async () => {
    const { userId, a } = await pair();
    await repo.addTransactions([{ id: "t1", date: "2026-12-01", amountCents: 100, description: "CORNER SHOP" } as never], "2026-12-24T00:00:00.000Z", a.db);
    await repo.dismissFinding("fee:abc", "2026-12-24T00:00:00.000Z", a.db);
    a.sent.length = 0;
    await a.sync();
    expect(a.sent.every((s) => s.method === "GET")).toBe(true);
    expect(await rows(userId)).toEqual([]);
  });

  it("sample data can't be sent, even by mistake", async () => {
    const { userId, a } = await pair();
    const demo = demoDatabase();
    await repo.replaceAllData(buildDemoData("2026-12-24"), demo);
    await demo.syncState.put({ ...(await readState(a.db))! });
    a.sent.length = 0;
    await expect(sync({ db: demo, remote: a.remote, key: a.held() })).rejects.toThrow("Sample data never syncs.");
    expect(a.sent.filter((s) => s.method !== "GET")).toEqual([]);
    expect(await rows(userId)).toEqual([]);
    await demo.delete();
  });
});

describe("what the server can do", () => {
  it("changing a stored record in any way makes it unreadable, and nothing here changes", async () => {
    const changes: [string, string][] = [
      ["its contents", "data = overlay(data placing 'AAAA' from 9 for 4)"],
      ["its time", "updated_at = updated_at + 100000000000"],
      ["whether it's deleted", "updated_at = updated_at + 1, deleted = true"],
      ["its type", "updated_at = updated_at + 1, type = 'debt'"],
    ];
    for (const [what, set] of changes) {
      const { userId, a, b } = await pair();
      await repo.putBill(bill("x"), a.db);
      await a.sync();
      await b.sync();
      await server.pg.exec("alter table public.sync_records disable trigger user");
      await server.pg.query(`update public.sync_records set ${set}, seq = seq + 1000000 where user_id = $1`, [userId]);
      await server.pg.exec("alter table public.sync_records enable trigger user");
      await b.sync();
      expect(await billNames(b), what).toEqual(["x"]);
      expect((await readState(b.db))?.unreadable, what).toBe(1);
    }
  });

  it("swapping two records' contents doesn't work either", async () => {
    const { userId, a, b } = await pair();
    await repo.putBill(bill("x"), a.db);
    await repo.putBill(bill("y"), a.db);
    await a.sync();
    const [x, y] = await rows(userId);
    await server.pg.exec("alter table public.sync_records disable trigger user");
    for (const [to, from] of [[x, y], [y, x]]) {
      await server.pg.query("update public.sync_records set iv = $3, data = $4 where user_id = $1 and id = $2", [userId, to.id, from.iv, from.data]);
    }
    await server.pg.exec("alter table public.sync_records enable trigger user");
    await b.sync();
    expect(await billNames(b)).toEqual([]);
    expect((await readState(b.db))?.unreadable).toBe(2);
  });

  it("a record that says one thing outside and another inside isn't used", async () => {
    const { userId, a, b } = await pair();
    const id = await recordId(a.key, "bill", "x");
    for (const [deleted, value] of [[true, bill("x")], [false, null]] as const) {
      const label = { type: "bill", id, updatedAt: tick(), deleted };
      const sealed = await sealRecord(a.key, { userId, ...label }, { id: "x", value });
      const state = (await readState(b.db))!;
      await a.remote.push(state.keyId, [{ ...label, ...sealed }]);
      await b.sync();
      expect((await readState(b.db))!.unreadable).toBe(state.unreadable + 1);
    }
    expect(await billNames(b)).toEqual([]);
  });

  it("a server that repeats itself for ever is given up on", async () => {
    const { a } = await pair();
    await repo.putBill(bill("x"), a.db);
    await a.sync();
    const page = a.remote.pull;
    const stuck = { ...a.remote, pull: () => page(0) };
    expect((await problem(sync({ db: a.db, remote: stuck, key: a.held() }))).kind).toBe("failed");
  });
});

describe("when it can't", () => {
  const cases: [string, (d: Device) => void, ProblemKind][] = [
    ["no connection", (d) => (d.fault = () => "lost"), "offline"],
    ["the project is paused", (d) => (d.fault = () => "paused"), "busy"],
    ["the server has a problem", (d) => (d.fault = () => () => ({ status: 503, body: "" })), "busy"],
    ["the session has ended", (d) => (d.fault = () => () => ({ status: 401, body: '{"code":"PGRST301","message":""}' })), "signed-out"],
    ["it makes no sense", (d) => (d.fault = () => () => ({ status: 400, body: '{"code":"XX000","message":""}' })), "failed"],
  ];
  it.each(cases)("%s: says so, and keeps what's here to send later", async (_, breakIt, kind) => {
    const { a, b } = await pair();
    await repo.putBill(bill("x"), a.db);
    breakIt(a);
    expect((await problem(a.sync())).kind).toBe(kind);
    expect(await billNames(a)).toEqual(["x"]);
    a.fault = () => "ok";
    await a.sync();
    await b.sync();
    expect(await billNames(b)).toEqual(["x"]);
  });

  it("before the SQL has been run: unavailable, and local data is left alone", async () => {
    const bare = await openSyncDb({ migrated: false });
    const userId = await bare.addUser();
    const d = new Device(bare, userId, "bare", tick);
    await repo.putBill(bill("x"), d.db);
    for (const ask of [() => d.remote.keys(), () => d.remote.keyId(), () => d.remote.pull(0), () => d.remote.deleteAccount(), () => d.setUp(PASSPHRASE)]) {
      expect((await problem(ask())).kind).toBe("unavailable");
    }
    expect(await billNames(d)).toEqual(["x"]);
    expect(await readState(d.db)).toBeUndefined();
    await bare.pg.close();
  }, 30_000);

  it("the account is full: says so, and the rest still syncs", async () => {
    const { userId, a } = await pair();
    await server.pg.exec("alter table public.sync_records disable trigger user");
    await server.pg.query(
      `insert into public.sync_records (user_id, id, key_id, type, updated_at, deleted, iv, data, seq)
       select $1, gen_random_uuid(), key_id, 'bill', 1, false, 'AAAAAAAAAAAAAAAA', repeat('AAAA', 50000), 0
       from public.sync_keys, generate_series(1, 110) where user_id = $1`,
      [userId],
    );
    await server.pg.exec("alter table public.sync_records enable trigger user");
    await repo.putBill(bill("x"), a.db);
    expect((await problem(a.sync())).kind).toBe("full");
    expect(await billNames(a)).toEqual(["x"]);
    expect(await unsent(a.db)).toHaveLength(1);
  });

  it("signed in as someone else: nothing is asked or sent", async () => {
    const { a } = await pair();
    await repo.putBill(bill("x"), a.db);
    const other = device(await server.addUser(), "other");
    // As if another tab signed in to a different account.
    const mixed = connect(other.client, a.userId);
    expect((await problem(sync({ db: a.db, remote: mixed, key: a.held() }))).kind).toBe("signed-out");
    expect(other.sent).toEqual([]);
    await other.client.auth.signOut({ scope: "local" });
    expect((await problem(other.remote.keyId())).kind).toBe("signed-out");
  });
});

describe("the keys", () => {
  it("only the first device to set up gets to; a lost answer isn't mistaken for another device", async () => {
    const userId = await server.addUser();
    const [a, b] = [device(userId, "a"), device(userId, "b")];
    const first = await createKeys(userId, PASSPHRASE);
    a.fault = ({ method }) => (method === "POST" ? "unanswered" : "ok");
    expect((await problem(a.remote.addKeys(first.keys))).kind).toBe("offline");
    a.fault = () => "ok";
    expect(await a.remote.addKeys(first.keys)).toBe(true);
    expect(await b.remote.addKeys((await createKeys(userId, PASSPHRASE)).keys)).toBe(false);
    expect(await b.remote.keys()).toEqual(first.keys);
  });

  it("another device unlocks with the passphrase or the recovery key, and with nothing else", async () => {
    const userId = await server.addUser();
    const a = device(userId, "a");
    const { recoveryKey } = await a.setUp(PASSPHRASE);
    await repo.putBill(bill("x"), a.db);
    await a.sync();
    const b = device(userId, "b");
    const keys = (await b.remote.keys())!;
    expect(await unlock(userId, keys, { passphrase: "orbit lantern pickle marble" })).toBeNull();
    for (const secret of [{ passphrase: PASSPHRASE }, { recoveryKey }]) {
      const key = (await unlock(userId, keys, secret))!;
      expect((await download(b.remote, key, { userId, keyId: keys.keyId })).changes.map((c) => c.id)).toEqual(["x"]);
    }
  });

  it("a new passphrase or recovery key replaces only its own copy, and every device keeps syncing", async () => {
    const userId = await server.addUser();
    const [a, b] = [device(userId, "a"), device(userId, "b")];
    const { keys, recoveryKey } = await a.setUp(PASSPHRASE);
    await b.join(a.key);

    const changed = (await changePassphrase(userId, keys, { passphrase: PASSPHRASE }, "velvet cactus thunder raisin"))!;
    await a.remote.updateKeys(changed, "passphrase");
    expect(await b.remote.keys()).toEqual(changed);
    // B still has the old copy of the keys. Its new recovery key doesn't bring the old passphrase back.
    const replaced = (await replaceRecoveryKey(userId, keys, { recoveryKey }))!;
    await b.remote.updateKeys(replaced.keys, "recovery");
    const now = (await a.remote.keys())!;
    expect(await unlock(userId, now, { passphrase: PASSPHRASE })).toBeNull();
    expect(await unlock(userId, now, { recoveryKey })).toBeNull();
    expect(await unlock(userId, now, { passphrase: "velvet cactus thunder raisin" })).not.toBeNull();
    expect(await unlock(userId, now, { recoveryKey: replaced.recoveryKey })).not.toBeNull();

    await repo.putBill(bill("x"), a.db);
    await a.sync();
    await b.sync();
    expect(await billNames(b)).toEqual(["x"]);
  });

  it("starting over: the old copy goes, other devices stop and keep their data", async () => {
    const { userId, a, b } = await pair();
    await repo.putBill(bill("x"), a.db);
    await a.sync();
    await b.sync();
    const old = (await readState(a.db))!.keyId;
    await a.remote.removeKeys(old);
    expect(await rows(userId)).toEqual([]);
    expect((await problem(b.sync())).kind).toBe("key-changed");

    await a.setUp("velvet cactus thunder raisin");
    await a.sync();
    await repo.putBill(bill("only on b"), b.db);
    expect((await problem(b.sync())).kind).toBe("key-changed");
    expect(await billNames(b)).toEqual(["only on b", "x"]);
    // An old copy of the page can't delete, or re-wrap, the new one.
    await b.remote.removeKeys(old);
    expect(await rows(userId)).toHaveLength(1);
    const stale = (await createKeys(userId, PASSPHRASE)).keys;
    expect((await problem(b.remote.updateKeys(stale, "passphrase"))).kind).toBe("key-changed");

    await b.join(a.key);
    await b.sync();
    await a.sync();
    expect(await billNames(a)).toEqual(["only on b", "x"]);
  });

  it("an old key is never used with a new copy", async () => {
    // Two tabs on one device: the other one started over and set up again.
    const { userId, a } = await pair();
    await repo.putBill(bill("x"), a.db);
    await a.sync();
    const old = a.held();
    await a.remote.removeKeys(old.keyId);
    await a.setUp("velvet cactus thunder raisin");
    await a.sync();
    await repo.putBill(bill("y"), a.db);
    a.sent.length = 0;
    await expect(sync({ db: a.db, remote: a.remote, key: old })).rejects.toThrow(StoppedError);
    await expect(sync({ db: a.db, remote: a.remote, key: { ...a.held(), userId: "someone-else" } })).rejects.toThrow(StoppedError);
    expect(a.sent).toEqual([]);
    expect((await readState(a.db))?.unreadable).toBe(0);
    // The tab with the new one carries on.
    await a.sync();
    expect(await rows(userId)).toHaveLength(2);
    const fresh = device(userId, "fresh");
    await fresh.join(a.key);
    expect(await billNames(fresh)).toEqual(["x", "y"]);
  });

  it("started over in the middle of another device's sync: nothing is mixed up", async () => {
    const { userId, a, b } = await pair();
    await repo.putBill(bill("x"), a.db);
    await a.sync();
    await repo.putBill(bill("y"), b.db);
    const old = (await readState(b.db))!.keyId;
    // B has checked the key, and is about to send.
    b.fault = ({ method }) => (method === "POST" ? "lost" : "ok");
    await problem(b.sync());
    b.fault = () => "ok";
    await a.remote.removeKeys(old);
    await a.setUp("velvet cactus thunder raisin");
    await a.sync();
    const late = { ...b.remote, keyId: async () => old };
    expect((await problem(sync({ db: b.db, remote: late, key: b.held() }))).kind).toBe("key-changed");
    // Seen while reading: the new copy isn't taken for damaged records.
    expect((await readState(b.db))?.unreadable).toBe(0);
    expect(await billNames(b)).toEqual(["x", "y"]);
    expect(await rows(userId)).toHaveLength(1);
  });
});

describe("deleting the account", () => {
  it("takes every row and the user with it, nobody else's, and leaves the devices alone", async () => {
    const { userId, a, b } = await pair();
    const other = await pair();
    for (const d of [a, other.a]) {
      await repo.putBill(bill("x"), d.db);
      await d.sync();
    }
    await a.remote.deleteAccount();
    const count = async (table: string, column: string, id: string) =>
      (await server.pg.query<{ n: number }>(`select count(*)::int as n from ${table} where ${column} = $1`, [id])).rows[0].n;
    for (const [table, column] of [["public.sync_records", "user_id"], ["public.sync_keys", "user_id"], ["auth.sessions", "user_id"], ["auth.users", "id"]]) {
      expect(await count(table, column, userId), table).toBe(0);
      expect(await count(table, column, other.userId), table).toBe(1);
    }
    expect(await billNames(a)).toEqual(["x"]);
    // A token that hasn't run out yet can't bring anything back.
    expect((await problem(b.sync())).kind).toBe("key-changed");
    expect((await problem(b.setUp(PASSPHRASE))).kind).toBe("key-changed");
    expect(await rows(userId)).toEqual([]);
  });
});
