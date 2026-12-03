import { describe, expect, it } from "vitest";
import { moneyParts } from "@/lib/money";

describe("moneyParts", () => {
  it.each([
    [174015, "", "$1,740", "15", "$1,740.15"],
    [5, "", "$0", "05", "$0.05"],
    [0, "", "$0", "00", "$0.00"],
    [100, "", "$1", "00", "$1.00"],
    [123456789, "", "$1,234,567", "89", "$1,234,567.89"],
  ])("%i → %s%s.%s", (cents, sign, whole, c, text) => {
    expect(moneyParts(cents)).toEqual({ sign, whole, cents: c, text });
  });

  it("splits a signed negative amount with a real minus sign", () => {
    expect(moneyParts(-3500, { signed: true })).toEqual({
      sign: "−",
      whole: "$35",
      cents: "00",
      text: "−$35.00",
    });
  });

  it("never prints a negative zero", () => {
    expect(moneyParts(-0, { signed: true }).sign).toBe("");
    expect(moneyParts(-0).text).toBe("$0.00");
  });

  it("puts the parts back together to the exact formatted amount", () => {
    for (const cents of [1, 99, 101, 99999, 1000000, -1, -250050]) {
      const p = moneyParts(cents, { signed: true });
      expect(`${p.sign}${p.whole}.${p.cents}`).toBe(p.text);
    }
  });
});
