import { describe, expect, it } from "vitest";
import { formatCents } from "@/lib/format";
import { amountValue, rollingChars } from "@/lib/odometer";

const joined = (prev: string | undefined, next: string) =>
  rollingChars(prev, next)
    .map((c) => c.char)
    .join("");
const rolled = (prev: string, next: string) =>
  rollingChars(prev, next)
    .filter((c) => c.from !== undefined)
    .map((c) => `${c.from}>${c.char}`);

describe("rollingChars", () => {
  it("always settles on the new amount exactly, to the cent", () => {
    const amounts = [0, 1, 99, 100, 81152, 77652, 100000, 123456789, 5];
    for (const a of amounts) {
      for (const b of amounts) {
        expect(joined(formatCents(a), formatCents(b))).toBe(formatCents(b));
      }
    }
    expect(joined(undefined, "$811.52")).toBe("$811.52");
  });

  it("rolls only the digits that changed", () => {
    // $811.52 → $816.52: only the ones digit changes.
    expect(rolled("$811.52", "$816.52")).toEqual(["1>6"]);
    // $811.52 → $776.52: every dollar digit changes, the cents don't.
    expect(rolled("$811.52", "$776.52")).toEqual(["8>7", "1>7", "1>6"]);
    expect(rolled("$811.52", "$811.52")).toEqual([]);
  });

  it("matches places from the right when the length changes", () => {
    // $999.99 → $1,000.00: every old digit rolls, the new "1," just appears.
    const chars = rollingChars("$999.99", "$1,000.00");
    expect(chars.filter((c) => c.from).map((c) => c.from)).toEqual([
      "9", "9", "9", "9", "9",
    ]);
    expect(chars[1]).toEqual({ key: "8", char: "1" });
  });

  it("rolls up when the amount grows and down when it shrinks", () => {
    expect(rollingChars("$811.52", "$846.52")[3].direction).toBe("up");
    expect(rollingChars("$846.52", "$811.52")[3].direction).toBe("down");
  });

  it("can follow the whole amount's direction when rolling only its cents", () => {
    // $811.52 → $846.00 went up, though the cents alone went down.
    expect(rollingChars("52", "00", "up")[0].direction).toBe("up");
  });

  it("keeps each place's key, counted from the right", () => {
    expect(rollingChars("$1.00", "$12.00").map((c) => c.key)).toEqual([
      "6", "5", "4", "3", "2", "1",
    ]);
  });
});

describe("amountValue", () => {
  it.each([
    ["$811.52", 811.52],
    ["$1,000.00", 1000],
    ["−$35.00", -35],
    ["$0.00", 0],
  ])("%s → %d", (text, n) => {
    expect(amountValue(text)).toBe(n);
  });
});
