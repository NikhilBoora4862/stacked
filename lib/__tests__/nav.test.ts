import { describe, expect, it } from "vitest";
import { currentIndex, indicatorPosition, isCurrent } from "@/lib/nav";

const MAIN = ["/", "/plans", "/calendar", "/paycheck"];

describe("isCurrent", () => {
  it("matches the page and pages under it, but / only exactly", () => {
    expect(isCurrent("/", "/")).toBe(true);
    expect(isCurrent("/plans", "/")).toBe(false);
    expect(isCurrent("/plans/view", "/plans")).toBe(true);
    expect(isCurrent("/plansx", "/plans")).toBe(false);
  });
});

describe("currentIndex / indicatorPosition", () => {
  it("finds the current item", () => {
    expect(currentIndex(MAIN, "/")).toBe(0);
    expect(currentIndex(MAIN, "/plans/new")).toBe(1);
    expect(currentIndex(MAIN, "/paycheck")).toBe(3);
    expect(currentIndex(MAIN, "/about")).toBe(-1);
  });

  it("hides the indicator where it was when nothing is current", () => {
    expect(indicatorPosition(MAIN, "/calendar")).toEqual({ index: 2, visible: true });
    expect(indicatorPosition(MAIN, "/about", 2)).toEqual({ index: 2, visible: false });
  });
});
