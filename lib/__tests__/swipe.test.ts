import { describe, expect, it } from "vitest";
import { swipeAxis, swipeOffset, swipeOutcome, swipeProgress } from "@/lib/swipe";

describe("swipe", () => {
  it("waits for a clear direction before deciding swipe or scroll", () => {
    expect(swipeAxis(3, 2)).toBeNull();
    expect(swipeAxis(12, 4)).toBe("x");
    expect(swipeAxis(-12, 4)).toBe("x");
    expect(swipeAxis(4, 12)).toBe("y");
  });

  it("follows the finger rightward only, up to the row's width", () => {
    expect(swipeOffset(-30, 300)).toBe(0);
    expect(swipeOffset(90, 300)).toBe(90);
    expect(swipeOffset(500, 300)).toBe(300);
  });

  it("marks paid past 40% of the row and springs back short of it", () => {
    expect(swipeOutcome(119, 300)).toBe("cancel");
    expect(swipeOutcome(120, 300)).toBe("commit");
    expect(swipeOutcome(300, 300)).toBe("commit");
    expect(swipeOutcome(0, 300)).toBe("cancel");
    expect(swipeOutcome(10, 0)).toBe("cancel");
  });

  it("fills the progress by the threshold", () => {
    expect(swipeProgress(0, 300)).toBe(0);
    expect(swipeProgress(60, 300)).toBe(0.5);
    expect(swipeProgress(250, 300)).toBe(1);
    expect(swipeProgress(10, 0)).toBe(0);
  });
});
