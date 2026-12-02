import { describe, expect, it } from "vitest";
import {
  addDaysISO,
  addMonthsISO,
  compareISO,
  dayOfWeek,
  daysBetweenISO,
  formDateError,
  isDateInRange,
  isISODate,
  lastDayOfMonthISO,
  latestFormDate,
  startOfWeekISO,
  toDate,
} from "@/lib/dates";

describe("isISODate / toDate", () => {
  it("accepts real calendar dates", () => {
    expect(isISODate("2026-01-31")).toBe(true);
    expect(isISODate("2028-02-29")).toBe(true);
  });

  it("rejects impossible or malformed dates", () => {
    expect(isISODate("2026-02-29")).toBe(false);
    expect(isISODate("2026-13-01")).toBe(false);
    expect(isISODate("2026-1-5")).toBe(false);
    expect(isISODate("2026-01-05T00:00:00Z")).toBe(false);
    expect(isISODate("")).toBe(false);
    expect(() => toDate("nope")).toThrow();
  });
});

describe("addDaysISO", () => {
  it("crosses month and year boundaries", () => {
    expect(addDaysISO("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDaysISO("2026-12-25", 14)).toBe("2027-01-08");
  });

  it("is unaffected by DST transitions", () => {
    // US DST starts 2026-03-08 and ends 2026-11-01.
    expect(addDaysISO("2026-03-07", 1)).toBe("2026-03-08");
    expect(addDaysISO("2026-03-07", 2)).toBe("2026-03-09");
    expect(addDaysISO("2026-10-31", 1)).toBe("2026-11-01");
    expect(addDaysISO("2026-10-31", 2)).toBe("2026-11-02");
  });
});

describe("addMonthsISO", () => {
  it("clamps to the end of shorter months", () => {
    expect(addMonthsISO("2025-01-31", 1)).toBe("2025-02-28");
    expect(addMonthsISO("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonthsISO("2026-03-31", 1)).toBe("2026-04-30");
  });
});

describe("week and month helpers", () => {
  it("startOfWeekISO returns the Sunday on or before", () => {
    expect(startOfWeekISO("2026-03-01")).toBe("2026-03-01"); // Sunday
    expect(startOfWeekISO("2026-03-07")).toBe("2026-03-01"); // Saturday
    expect(startOfWeekISO("2026-01-01")).toBe("2025-12-28"); // Thursday
  });

  it("lastDayOfMonthISO handles leap years", () => {
    expect(lastDayOfMonthISO("2026-02-10")).toBe("2026-02-28");
    expect(lastDayOfMonthISO("2028-02-10")).toBe("2028-02-29");
  });

  it("dayOfWeek and compareISO", () => {
    expect(dayOfWeek("2026-03-01")).toBe(0);
    expect(dayOfWeek("2026-03-07")).toBe(6);
    expect(compareISO("2026-01-09", "2026-01-10")).toBe(-1);
    expect(compareISO("2026-01-10", "2026-01-10")).toBe(0);
    expect(compareISO("2027-01-01", "2026-12-31")).toBe(1);
  });
});

describe("daysBetweenISO", () => {
  it.each([
    ["2026-12-01", "2026-12-04", 3],
    ["2026-12-04", "2026-12-01", -3],
    ["2026-12-01", "2026-12-01", 0],
    ["2028-02-28", "2028-03-01", 2],
    // Spring-forward DST weekend in the US: still whole calendar days.
    ["2026-03-07", "2026-03-09", 2],
  ])("%s → %s is %i", (from, to, days) => {
    expect(daysBetweenISO(from, to)).toBe(days);
  });
});

describe("date range", () => {
  it("accepts 2000 through 2099 only", () => {
    expect(isDateInRange("2000-01-01")).toBe(true);
    expect(isDateInRange("2099-12-31")).toBe(true);
    expect(isDateInRange("1999-12-31")).toBe(false);
    expect(isDateInRange("2100-01-01")).toBe(false);
    expect(isDateInRange("9999-12-25")).toBe(false);
    expect(isDateInRange("2026-02-30")).toBe(false);
  });

  it("lets forms go a year ahead, clamped to the range", () => {
    expect(latestFormDate("2026-12-02")).toBe("2027-12-02");
    expect(latestFormDate("2028-02-29")).toBe("2029-02-28");
    expect(latestFormDate("2099-06-01")).toBe("2099-12-31");
  });

  it("explains why a form date can't be used", () => {
    const today = "2026-12-02";
    expect(formDateError("", today, "Pick a date.")).toBe("Pick a date.");
    expect(formDateError("1999-05-01", today, "x")).toBe(
      "Pick a date in 2000 or later.",
    );
    expect(formDateError("2027-12-03", today, "x")).toBe(
      "Pick a date within the next year.",
    );
    expect(formDateError("2027-12-02", today, "x")).toBeNull();
    expect(formDateError("2020-02-29", today, "x")).toBeNull();
  });
});
