import { describe, expect, it } from "vitest";
import {
  RING_GRID_CLASSES,
  RING_MAX_FIT,
  ringColumns,
  ringFitWidth,
  ringGridStyle,
  ringsThatFit,
} from "@/lib/ring-grid";

describe("ringsThatFit", () => {
  it("fits 5 rings in the 522px card at 1440px, 4 at 1280px", () => {
    expect(ringsThatFit(522)).toBe(5);
    expect(ringsThatFit(442)).toBe(4);
  });

  it("always fits at least one", () => {
    expect(ringsThatFit(40)).toBe(1);
  });

  it("agrees with ringFitWidth at the edges", () => {
    for (let fit = 1; fit <= 12; fit++) {
      expect(ringsThatFit(ringFitWidth(fit))).toBe(fit);
      expect(ringsThatFit(ringFitWidth(fit) - 1)).toBe(Math.max(1, fit - 1));
    }
  });
});

describe("ringColumns", () => {
  it("puts every ring on one row when they fit", () => {
    expect(ringColumns(5, 5)).toBe("auto-fill");
    expect(ringColumns(2, 8)).toBe("auto-fill");
  });

  it("balances the rows when they don't", () => {
    expect(ringColumns(5, 4)).toBe(3); // 3 + 2
    expect(ringColumns(7, 6)).toBe(4); // 4 + 3
    expect(ringColumns(9, 4)).toBe(3); // 3 + 3 + 3
    expect(ringColumns(4, 3)).toBe(2); // 2 + 2
    expect(ringColumns(10, 3)).toBe(2); // not 3 + 3 + 3 + 1
    expect(ringColumns(3, 1)).toBe(1);
  });

  it("never leaves one ring alone on a row", () => {
    for (let count = 2; count <= 30; count++) {
      for (let fit = 2; fit <= 12; fit++) {
        const cols = ringColumns(count, fit);
        if (cols === "auto-fill") continue;
        expect(cols).toBeLessThanOrEqual(fit);
        expect(count % cols !== 1 || cols <= 2).toBe(true);
      }
    }
  });
});

describe("RING_GRID_CLASSES and ringGridStyle", () => {
  it("has one class per fit, at ringFitWidth, reading its own variable", () => {
    const classes = RING_GRID_CLASSES.split(" ");
    expect(classes).toHaveLength(RING_MAX_FIT);
    classes.forEach((c, i) => {
      const fit = i + 1;
      if (fit > 1) expect(c.startsWith(`@min-[${ringFitWidth(fit)}px]:`)).toBe(true);
      expect(c).toContain(`var(--ring-cols-${fit})`);
    });
  });

  it("sets every variable for the sample's 5 plans", () => {
    const style = ringGridStyle(5);
    expect(style["--ring-cols-4"]).toBe("3");
    expect(style["--ring-cols-5"]).toBe("auto-fill");
    expect(Object.keys(style)).toHaveLength(RING_MAX_FIT);
  });
});
