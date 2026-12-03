import { describe, expect, it } from "vitest";
import { cubicBezier, easeMotion } from "@/lib/motion";

describe("cubicBezier", () => {
  it("is exact at both ends", () => {
    expect(easeMotion(0)).toBe(0);
    expect(easeMotion(1)).toBe(1);
    expect(easeMotion(-1)).toBe(0);
    expect(easeMotion(2)).toBe(1);
  });

  it("is a straight line for linear control points", () => {
    const linear = cubicBezier(0, 0, 1, 1);
    for (const t of [0.1, 0.25, 0.5, 0.9]) {
      expect(linear(t)).toBeCloseTo(t, 4);
    }
  });

  it("eases out: fast at the start, never going backwards", () => {
    expect(easeMotion(0.25)).toBeGreaterThan(0.5);
    let last = 0;
    for (let i = 1; i <= 100; i++) {
      const v = easeMotion(i / 100);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });
});
