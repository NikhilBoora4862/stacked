import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyPending,
  isReflected,
  overrideFor,
  type PendingChange,
  type RawPlanData,
} from "@/lib/optimistic";
import {
  pendingChanges,
  prunePending,
  resetPending,
  SETTLE_MS,
  subscribePending,
  withPending,
} from "@/lib/optimistic-store";
import type { ExtraPayment, Plan } from "@/lib/types";

const plan = (id: string, createdAt: string, merchant = id): Plan => ({
  id,
  provider: "klarna",
  merchant,
  purchaseCents: 10000,
  planType: "pay_in_4",
  startDate: "2026-12-01",
  installmentCount: 4,
  firstPaymentAtPurchase: true,
  createdAt,
});

const zara = plan("zara", "2026-11-02T00:00:00Z");
const nike = plan("nike", "2026-11-01T00:00:00Z");
const extra: ExtraPayment = {
  id: "x1",
  planId: "zara",
  kind: "extra",
  amountCents: 500,
  date: "2026-12-02",
  allocations: [{ index: 3, cents: 500 }],
  createdAt: "2026-12-02T00:00:00Z",
};
const raw: RawPlanData = {
  plans: [zara, nike],
  overrides: [{ planId: "zara", index: 0, status: "paid", paidAt: "2026-12-01" }],
  extras: [extra],
};

describe("applyPending", () => {
  it("returns the read itself when nothing is pending", () => {
    expect(applyPending(raw, [])).toBe(raw);
  });

  it("marks a payment paid, with today's date", () => {
    const shown = applyPending(raw, [
      { kind: "status", planId: "nike", index: 1, override: overrideFor("nike", 1, "paid", "2026-12-03") },
    ]);
    expect(shown.overrides).toContainEqual({ planId: "nike", index: 1, status: "paid", paidAt: "2026-12-03" });
    expect(shown.overrides).toHaveLength(2);
  });

  it("replaces a status, and clears one back to upcoming", () => {
    const missed = applyPending(raw, [
      { kind: "status", planId: "zara", index: 0, override: overrideFor("zara", 0, "missed", "2026-12-03") },
    ]);
    expect(missed.overrides).toEqual([{ planId: "zara", index: 0, status: "missed" }]);
    const cleared = applyPending(raw, [{ kind: "status", planId: "zara", index: 0, override: null }]);
    expect(cleared.overrides).toEqual([]);
  });

  it("ignores a status for a plan that isn't there", () => {
    const shown = applyPending(raw, [
      { kind: "status", planId: "gone", index: 0, override: overrideFor("gone", 0, "paid", "2026-12-03") },
    ]);
    expect(shown.overrides).toEqual(raw.overrides);
  });

  it("removes a plan with its statuses and extra payments", () => {
    const shown = applyPending(raw, [{ kind: "remove-plan", planId: "zara" }]);
    expect(shown.plans).toEqual([nike]);
    expect(shown.overrides).toEqual([]);
    expect(shown.extras).toEqual([]);
  });

  it("adds a plan in newest-first order", () => {
    const newest = plan("apple", "2026-12-03T00:00:00Z");
    const between = plan("best-buy", "2026-11-01T12:00:00Z");
    const shown = applyPending(raw, [
      { kind: "put-plan", plan: newest, overrides: [], extras: [] },
      { kind: "put-plan", plan: between, overrides: [], extras: [] },
    ]);
    expect(shown.plans.map((p) => p.id)).toEqual(["apple", "zara", "best-buy", "nike"]);
  });

  it("puts a deleted plan back exactly (Undo), in order, after its removal", () => {
    const snapshot = { plan: zara, overrides: raw.overrides, extras: [extra] };
    const shown = applyPending(raw, [
      { kind: "remove-plan", planId: "zara" },
      { kind: "put-plan", ...snapshot },
    ]);
    expect(shown).toEqual(raw);
  });

  it("doesn't change the read it was given", () => {
    const copy = structuredClone(raw);
    applyPending(raw, [{ kind: "remove-plan", planId: "zara" }]);
    expect(raw).toEqual(copy);
  });
});

describe("isReflected", () => {
  const paid: PendingChange = {
    kind: "status",
    planId: "zara",
    index: 0,
    override: { planId: "zara", index: 0, status: "paid", paidAt: "2026-12-01" },
  };

  it("sees a status once the read stores the same one", () => {
    expect(isReflected(paid, raw)).toBe(true);
    expect(isReflected({ ...paid, override: { ...paid.override!, paidAt: "2026-12-03" } } as PendingChange, raw)).toBe(false);
    expect(isReflected({ kind: "status", planId: "nike", index: 0, override: null }, raw)).toBe(true);
    expect(isReflected({ kind: "status", planId: "zara", index: 0, override: null }, raw)).toBe(false);
  });

  it("sees a removal only where the read covers that plan", () => {
    const gone: PendingChange = { kind: "remove-plan", planId: "apple" };
    expect(isReflected(gone, raw)).toBe(true);
    // One plan's page, for Zara: it can't vouch for Apple.
    expect(isReflected(gone, { plans: [zara], overrides: [], extras: [] }, "zara")).toBe(false);
    expect(isReflected(gone, { plans: [], overrides: [], extras: [] }, "apple")).toBe(true);
    expect(isReflected({ kind: "remove-plan", planId: "zara" }, raw)).toBe(false);
  });

  it("sees an added plan once it's read back", () => {
    expect(isReflected({ kind: "put-plan", plan: nike, overrides: [], extras: [] }, raw)).toBe(true);
    const apple = plan("apple", "2026-12-03T00:00:00Z");
    expect(isReflected({ kind: "put-plan", plan: apple, overrides: [], extras: [] }, raw)).toBe(false);
  });
});

describe("withPending", () => {
  const removeZara: PendingChange = { kind: "remove-plan", planId: "zara" };
  beforeEach(() => {
    resetPending();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("shows the change before the write lands", async () => {
    let finish!: () => void;
    const write = new Promise<void>((r) => (finish = r));
    const done = withPending(removeZara, () => write);
    expect(pendingChanges()).toEqual([removeZara]);
    expect(applyPending(raw, pendingChanges()).plans).toEqual([nike]);
    finish();
    await done;
  });

  it("rolls back and rethrows when the write fails", async () => {
    const heard = vi.fn();
    const stop = subscribePending(heard);
    await expect(
      withPending(removeZara, async () => {
        throw new Error("QuotaExceededError");
      }),
    ).rejects.toThrow("QuotaExceededError");
    expect(pendingChanges()).toEqual([]);
    expect(applyPending(raw, pendingChanges())).toBe(raw);
    expect(heard).toHaveBeenCalledTimes(2); // shown, then rolled back
    stop();
  });

  it("keeps a written change until a read shows it, so nothing flickers back", async () => {
    await withPending(removeZara, async () => "ok");
    // The live query hasn't caught up: the change still shows.
    prunePending(raw);
    expect(pendingChanges()).toEqual([removeZara]);
    // Now it has.
    prunePending({ plans: [nike], overrides: [], extras: [] });
    expect(pendingChanges()).toEqual([]);
  });

  it("never lets go of a change whose write is still running", async () => {
    let finish!: () => void;
    const done = withPending(removeZara, () => new Promise<void>((r) => (finish = r)));
    prunePending({ plans: [nike], overrides: [], extras: [] });
    expect(pendingChanges()).toEqual([removeZara]);
    finish();
    await done;
  });

  it("lets go of a written change after SETTLE_MS at most", async () => {
    await withPending(removeZara, async () => undefined);
    expect(pendingChanges()).toHaveLength(1);
    vi.advanceTimersByTime(SETTLE_MS);
    expect(pendingChanges()).toEqual([]);
  });

  it("resolves with the write's result", async () => {
    await expect(withPending(removeZara, async () => 42)).resolves.toBe(42);
  });

  it("keeps a failed Undo from hiding the change it would have undone", async () => {
    const paid: PendingChange = {
      kind: "status",
      planId: "nike",
      index: 1,
      override: overrideFor("nike", 1, "paid", "2026-12-03"),
    };
    await withPending(paid, async () => undefined);
    await expect(
      withPending({ kind: "status", planId: "nike", index: 1, override: null }, async () => {
        throw new Error("blocked");
      }),
    ).rejects.toThrow();
    expect(applyPending(raw, pendingChanges()).overrides).toContainEqual(paid.override);
  });
});
