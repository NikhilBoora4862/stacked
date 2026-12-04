import { describe, expect, it, vi } from "vitest";
import type { FlagStorage } from "@/lib/db";
import {
  PERSIST_ASKED_KEY,
  persistAfterFirstPlan,
  type PersistContext,
} from "@/lib/persist";

function memoryFlags(): FlagStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

function context(overrides: Partial<PersistContext> = {}) {
  const persist = vi.fn(async () => true);
  return {
    persist,
    ctx: {
      sampleData: false,
      planCount: 1,
      storage: { persist },
      flags: memoryFlags(),
      ...overrides,
    } satisfies PersistContext,
  };
}

describe("persistAfterFirstPlan", () => {
  it("asks once after the first real plan", async () => {
    const { ctx, persist } = context();
    expect(await persistAfterFirstPlan(ctx)).toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(ctx.flags?.getItem(PERSIST_ASKED_KEY)).toBe("1");
  });

  it("never asks again, even if the first plan is saved again", async () => {
    const { ctx, persist } = context();
    await persistAfterFirstPlan(ctx);
    expect(await persistAfterFirstPlan(ctx)).toBe(false);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it("never asks with sample data", async () => {
    const { ctx, persist } = context({ sampleData: true });
    expect(await persistAfterFirstPlan(ctx)).toBe(false);
    expect(persist).not.toHaveBeenCalled();
    expect(ctx.flags?.getItem(PERSIST_ASKED_KEY)).toBeNull();
  });

  it("doesn't ask for a second or later plan", async () => {
    const { ctx, persist } = context({ planCount: 2 });
    expect(await persistAfterFirstPlan(ctx)).toBe(false);
    expect(persist).not.toHaveBeenCalled();
  });

  it("does nothing where the browser has no persist()", async () => {
    const flags = memoryFlags();
    for (const storage of [undefined, {}]) {
      expect(
        await persistAfterFirstPlan({
          sampleData: false,
          planCount: 1,
          storage,
          flags,
        }),
      ).toBe(false);
    }
    expect(flags.getItem(PERSIST_ASKED_KEY)).toBeNull();
  });

  it("stays silent when persist() rejects", async () => {
    const persist = vi.fn(async (): Promise<boolean> => {
      throw new Error("denied");
    });
    const { ctx } = context({ storage: { persist } });
    await expect(persistAfterFirstPlan(ctx)).resolves.toBe(true);
  });

  it("still asks when browser storage is blocked", async () => {
    const throwing: FlagStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {},
    };
    for (const flags of [null, throwing]) {
      const { ctx, persist } = context({ flags });
      expect(await persistAfterFirstPlan(ctx)).toBe(true);
      expect(persist).toHaveBeenCalledTimes(1);
    }
  });
});
