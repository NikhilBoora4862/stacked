import { describe, expect, it } from "vitest";
import {
  formatCents,
  formatCentsCompact,
  formatDateRange,
  formatDateWithYear,
  formatDueDate,
  formatLongDate,
  formatMonthYear,
  formatPayDate,
  formatPercent,
  formatSignedCents,
  paycheckName,
  showsYear,
  todayISO,
} from "@/lib/format";

describe("formatCentsCompact", () => {
  it.each([
    [0, "$0"],
    [40, "<$1"],
    [6250, "$63"],
    [6249, "$62"],
    [99949, "$999"],
    [99950, "$1k"],
    [123456, "$1.2k"],
    [1250000, "$12.5k"],
  ])("%i → %s", (cents, out) => {
    expect(formatCentsCompact(cents)).toBe(out);
  });
});

describe("formatCents", () => {
  it("never prints negative zero", () => {
    expect(formatCents(-0)).toBe("$0.00");
  });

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

describe("the year rule (showsYear, formatDueDate, formatLongDate)", () => {
  const TODAY = "2026-12-03";

  it("same year: no year", () => {
    expect(showsYear("2026-12-19", TODAY)).toBe(false);
    expect(formatDueDate("2026-12-19", TODAY)).toBe("Dec 19");
    expect(formatLongDate("2026-12-19", TODAY)).toBe("Saturday, December 19");
  });

  it("next year: the year is shown", () => {
    expect(showsYear("2027-01-02", TODAY)).toBe(true);
    expect(formatDueDate("2027-01-02", TODAY)).toBe("Jan 2, 2027");
    expect(formatLongDate("2027-01-02", TODAY)).toBe(
      "Saturday, January 2, 2027",
    );
  });

  it("Dec 31 to Jan 1: the year flips with the date, either way", () => {
    // On New Year's Eve, tomorrow is in another year...
    expect(formatDueDate("2026-12-31", "2026-12-31")).toBe("Dec 31");
    expect(formatDueDate("2027-01-01", "2026-12-31")).toBe("Jan 1, 2027");
    // ...and on New Year's Day, yesterday is.
    expect(formatDueDate("2027-01-01", "2027-01-01")).toBe("Jan 1");
    expect(formatDueDate("2026-12-31", "2027-01-01")).toBe("Dec 31, 2026");
    expect(formatLongDate("2026-12-31", "2027-01-01")).toBe(
      "Thursday, December 31, 2026",
    );
  });
});

describe("todayISO", () => {
  it("uses the local calendar date", () => {
    // 11:30pm local on Nov 30 is still Nov 30, even though it's Dec 1 in UTC.
    expect(todayISO(new Date(2026, 10, 30, 23, 30))).toBe("2026-11-30");
  });
});

describe("formatPercent", () => {
  it.each([
    [0, "0%"],
    [0.4, "<1%"],
    [1, "1%"],
    [37.5, "38%"],
    [99.6, "99%"],
    [100, "100%"],
    [130.2, "130%"],
  ])("%d → %s", (pct, out) => {
    expect(formatPercent(pct)).toBe(out);
  });
});

describe("formatPayDate", () => {
  it("includes the weekday, and the year only outside today's year", () => {
    expect(formatPayDate("2026-12-04", "2026-11-30")).toBe("Fri, Dec 4");
    expect(formatPayDate("2027-01-08", "2026-11-30")).toBe("Fri, Jan 8, 2027");
  });
});

describe("formatDateRange", () => {
  const today = "2026-11-30";

  it("omits the year for a range in today's year", () => {
    expect(formatDateRange("2026-12-04", "2026-12-17", today)).toBe(
      "Dec 4 – Dec 17",
    );
  });

  it("shows the year once for a range wholly in another year", () => {
    expect(formatDateRange("2027-01-01", "2027-01-14", today)).toBe(
      "Jan 1 – Jan 14, 2027",
    );
    expect(formatDateRange("2025-03-02", "2025-03-15", today)).toBe(
      "Mar 2 – Mar 15, 2025",
    );
  });

  it("shows both years when the range crosses into a new year", () => {
    expect(formatDateRange("2026-12-25", "2027-01-07", today)).toBe(
      "Dec 25, 2026 – Jan 7, 2027",
    );
  });

  it("handles a single-day range", () => {
    expect(formatDateRange("2026-12-04", "2026-12-04", today)).toBe(
      "Dec 4 – Dec 4",
    );
  });
});

describe("formatMonthYear", () => {
  it.each([
    ["2026-12-01", "December 2026"],
    ["2027-01-31", "January 2027"],
    ["2028-02-29", "February 2028"],
  ])("%s → %s", (iso, expected) => {
    expect(formatMonthYear(iso)).toBe(expected);
  });
});

describe("formatSignedCents", () => {
  it.each([
    [3500, "$35.00"],
    [0, "$0.00"],
    // Callers negate totals for money going out; nothing due is -0.
    [-0, "$0.00"],
    [-3500, "−$35.00"],
    [-123456, "−$1,234.56"],
  ])("%i → %s", (cents, expected) => {
    expect(formatSignedCents(cents)).toBe(expected);
  });
});

describe("paycheckName", () => {
  // 2026-12-01 is a Tuesday.
  it.each([
    ["2026-12-01", "today's"],
    ["2026-12-02", "Wednesday's"],
    ["2026-12-04", "Friday's"],
    ["2026-12-07", "Monday's"],
    ["2026-12-08", "your Dec 8"],
    ["2026-12-18", "your Dec 18"],
    ["2027-01-01", "your Jan 1, 2027"],
  ])("%s → %s", (payDate, expected) => {
    expect(paycheckName(payDate, "2026-12-01")).toBe(expected);
  });
});

describe("formatDateRange with alwaysYear", () => {
  it("shows this year once, at the end", () => {
    expect(
      formatDateRange("2026-12-04", "2026-12-31", "2026-12-01", { alwaysYear: true }),
    ).toBe("Dec 4 – Dec 31, 2026");
  });
  it("still writes both years when the range crosses into a new one", () => {
    expect(
      formatDateRange("2026-12-18", "2027-01-14", "2026-12-01", { alwaysYear: true }),
    ).toBe("Dec 18, 2026 – Jan 14, 2027");
  });
});

describe("formatDateWithYear", () => {
  it("always shows the year, with no leading zero on the day", () => {
    expect(formatDateWithYear("2026-12-04")).toBe("Dec 4, 2026");
    expect(formatDateWithYear("2027-01-31")).toBe("Jan 31, 2027");
    expect(formatDateWithYear("2028-02-29")).toBe("Feb 29, 2028");
  });
});
