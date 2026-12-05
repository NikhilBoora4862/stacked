import { describe, expect, it } from "vitest";
import { countFromZero, countUpStart, interpolateCents } from "@/lib/count-up";
import { easeMotion } from "@/lib/motion";

describe("interpolateCents", () => {
  it("is exact at both ends, to the cent", () => {
    expect(interpolateCents(174015, 170515, 0)).toBe(174015);
    expect(interpolateCents(174015, 170515, 1)).toBe(170515);
    expect(interpolateCents(1, 2, 1.5)).toBe(2);
    expect(interpolateCents(1, 2, -0.5)).toBe(1);
  });

  it("only ever shows whole cents between the two amounts", () => {
    const from = 81152;
    const to = 1;
    for (let i = 0; i <= 60; i++) {
      const v = interpolateCents(from, to, easeMotion(i / 60));
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeLessThanOrEqual(from);
      expect(v).toBeGreaterThanOrEqual(to);
    }
  });

  it("lands on the final value over a full animation, up or down", () => {
    for (const [from, to] of [
      [0, 174015],
      [174015, 0],
      [-3500, 81152],
      [99999, 100000],
    ]) {
      const frames = Array.from({ length: 37 }, (_, i) =>
        interpolateCents(from, to, easeMotion(i / 36)),
      );
      expect(frames[0]).toBe(from);
      expect(frames.at(-1)).toBe(to);
    }
  });
});

describe("countUpStart", () => {
  it("doesn't animate the first time an amount is shown", () => {
    expect(countUpStart(undefined, 500)).toBeUndefined();
  });
  it("doesn't animate when nothing changed", () => {
    expect(countUpStart(500, 500)).toBeUndefined();
  });
  it("starts from the amount shown last time", () => {
    expect(countUpStart(500, 300)).toBe(500);
  });
});

describe("countFromZero", () => {
  const linear = (t: number) => t;
  it("starts at zero and ends exactly on the value", () => {
    expect(countFromZero(53271, 0, linear)).toBe(0);
    expect(countFromZero(53271, 0.5, linear)).toBe(26636);
    expect(countFromZero(53271, 1, linear)).toBe(53271);
    expect(countFromZero(53271, 1.4, linear)).toBe(53271);
  });

  it("eases, and lands on a value that changed mid-count", () => {
    expect(countFromZero(1000, 0.5, (t) => t * t)).toBe(250);
    expect(countFromZero(120, 1, linear)).toBe(120);
  });

  it("never goes below zero for a negative progress", () => {
    expect(countFromZero(1000, -0.2, linear)).toBe(0);
  });
});
