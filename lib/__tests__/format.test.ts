import { describe, expect, it } from "vitest";
import { formatCents, formatDueDate, todayISO } from "@/lib/format";

describe("formatCents", () => {
  it.each([
    [0, "$0.00"],
    [5, "$0.05"],
    [12999, "$129.99"],
    [123456, "$1,234.56"],
  ])("%i → %s", (cents, out) => {
    expect(formatCents(cents)).toBe(out);
  });
});

describe("formatDueDate", () => {
  it("omits the year within the current year", () => {
    expect(formatDueDate("2026-03-06", "2026-11-30")).toBe("Mar 6");
  });

  it("includes the year otherwise", () => {
    expect(formatDueDate("2027-01-03", "2026-11-30")).toBe("Jan 3, 2027");
  });
});

describe("todayISO", () => {
  it("uses the local calendar date", () => {
    // 11:30pm local on Nov 30 is still Nov 30, even though it's Dec 1 in UTC.
    expect(todayISO(new Date(2026, 10, 30, 23, 30))).toBe("2026-11-30");
  });
});
