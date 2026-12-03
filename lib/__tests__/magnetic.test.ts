import { describe, expect, it } from "vitest";
import { magneticOffset } from "@/lib/magnetic";

describe("magneticOffset", () => {
  it("leans toward the pointer in proportion, capped at 6px", () => {
    expect(magneticOffset(0, 0, 100, 25)).toEqual({ x: 0, y: 0 });
    expect(magneticOffset(50, -12.5, 100, 25)).toEqual({ x: 3, y: -3 });
    expect(magneticOffset(100, 25, 100, 25)).toEqual({ x: 6, y: 6 });
    expect(magneticOffset(400, -400, 100, 25)).toEqual({ x: 6, y: -6 });
  });

  it("is 0 for a zero-size button", () => {
    expect(magneticOffset(10, 10, 0, 0)).toEqual({ x: 0, y: 0 });
  });
});
