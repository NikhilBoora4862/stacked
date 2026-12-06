import { describe, expect, it } from "vitest";
import {
  describePeak,
  lineGeometry,
  monthlyCharges,
  peakIndex,
  seriesKey,
  seriesTotal,
  trendDescription,
  trendEnds,
  weeklyDue,
  type TrendPoint,
} from "@/lib/trend";
import type { Payment, Subscription } from "@/lib/types";

const pay = (dueDate: string, amountCents: number, status: Payment["status"] = "upcoming"): Payment => ({
  id: `${dueDate}-${amountCents}`,
  planId: "p",
  dueDate,
  amountCents,
  status,
});

describe("weeklyDue", () => {
  // Thursday, Dec 3, 2026: its week starts Sunday, Nov 29.
  const today = "2026-12-03";

  it("buckets unpaid payments into Sunday-start weeks from this one", () => {
    const series = weeklyDue(
      [
        pay("2026-11-29", 1000), // first day of this week
        pay("2026-12-05", 2501), // Saturday, same week
        pay("2026-12-06", 333), // next Sunday
        pay("2027-01-23", 700), // Saturday of week 8
      ],
      today,
    );
    expect(series.map((p) => p.start)).toEqual([
      "2026-11-29",
      "2026-12-06",
      "2026-12-13",
      "2026-12-20",
      "2026-12-27",
      "2027-01-03",
      "2027-01-10",
      "2027-01-17",
    ]);
    expect(series.map((p) => p.cents)).toEqual([3501, 333, 0, 0, 0, 0, 0, 700]);
  });

  it("leaves out paid payments and anything outside the weeks; keeps missed ones", () => {
    const series = weeklyDue(
      [
        pay("2026-12-01", 500, "paid"),
        pay("2026-12-02", 400, "missed"),
        pay("2026-11-28", 999), // the Saturday before
        pay("2027-01-24", 999), // the Sunday after week 8
      ],
      today,
    );
    expect(seriesTotal(series)).toBe(400);
  });

  it("crosses a year and a leap day", () => {
    const series = weeklyDue([pay("2028-02-29", 125), pay("2028-03-01", 75)], "2028-02-27", 2);
    expect(series).toEqual([
      { start: "2028-02-27", cents: 200 },
      { start: "2028-03-05", cents: 0 },
    ]);
  });
});

describe("monthlyCharges", () => {
  const sub = (fields: Partial<Subscription>): Subscription => ({
    id: "s",
    name: "Netflix",
    priceCents: 1549,
    cycle: "monthly",
    nextRenewal: "2026-12-04",
    status: "active",
    isTrial: false,
    category: "streaming",
    priceHistory: [{ date: "2026-01-01", priceCents: 1549 }],
    createdAt: "2026-01-01T00:00:00Z",
    ...fields,
  });

  it("charges each month from today on, a yearly one in its month only", () => {
    const series = monthlyCharges(
      [sub({}), sub({ id: "y", name: "Prime", priceCents: 13900, cycle: "yearly", nextRenewal: "2027-03-10" })],
      "2026-12-03",
      6,
    );
    expect(series.map((p) => p.start)).toEqual([
      "2026-12-01",
      "2027-01-01",
      "2027-02-01",
      "2027-03-01",
      "2027-04-01",
      "2027-05-01",
    ]);
    expect(series.map((p) => p.cents)).toEqual([1549, 1549, 1549, 1549 + 13900, 1549, 1549]);
    expect(peakIndex(series)).toBe(3);
  });

  it("counts a weekly subscription every week, and a 31st renewal in short months", () => {
    const weekly = monthlyCharges([sub({ cycle: "weekly", priceCents: 100, nextRenewal: "2027-01-01" })], "2027-01-01", 1);
    expect(weekly[0].cents).toBe(500); // Jan 1, 8, 15, 22, 29
    const late = monthlyCharges([sub({ nextRenewal: "2027-01-31", priceCents: 100 })], "2027-01-01", 3);
    expect(late.map((p) => p.cents)).toEqual([100, 100, 100]); // Jan 31, Feb 28, Mar 31
  });

  it("starts a trial at its end date, and skips paused and cancelled ones", () => {
    const series = monthlyCharges(
      [
        sub({
          isTrial: true,
          trialEndsOn: "2027-02-14",
          priceAfterTrial: 999,
          nextRenewal: "2027-02-14",
          priceCents: 999,
        }),
        sub({ id: "p", status: "paused" }),
        sub({ id: "c", status: "cancelled" }),
      ],
      "2026-12-03",
      4,
    );
    expect(series.map((p) => p.cents)).toEqual([0, 0, 999, 999]);
  });

  it("is all zeros with no subscriptions, and then has no peak", () => {
    const series = monthlyCharges([], "2026-12-03");
    expect(series).toHaveLength(12);
    expect(seriesTotal(series)).toBe(0);
    expect(peakIndex(series)).toBe(-1);
  });
});

describe("peakIndex", () => {
  const s = (...cents: number[]): TrendPoint[] => cents.map((c, i) => ({ start: `2026-12-0${i + 1}`, cents: c }));
  it("marks the first highest point", () => {
    expect(peakIndex(s(1, 5, 5, 2))).toBe(1);
    expect(peakIndex(s(0, 0, 3))).toBe(2);
    expect(peakIndex([])).toBe(-1);
  });
});

describe("lineGeometry", () => {
  it("spreads the points across the width, zero on the bottom, the peak at the top", () => {
    const { d, points } = lineGeometry([0, 50, 100], 200, 100, 10);
    expect(points).toEqual([
      { x: 0, y: 90 },
      { x: 100, y: 50 },
      { x: 200, y: 10 },
    ]);
    expect(d).toBe("M0 90 L100 50 L200 10");
  });

  it("draws all zeros flat along the bottom, and one point in the middle", () => {
    expect(lineGeometry([0, 0], 100, 40, 4).d).toBe("M0 36 L100 36");
    expect(lineGeometry([7], 100, 40, 4).points).toEqual([{ x: 50, y: 4 }]);
  });

  it("rounds to hundredths", () => {
    expect(lineGeometry([1, 2, 3], 100, 30, 0).points[1]).toEqual({ x: 50, y: 10 });
  });
});

describe("seriesKey", () => {
  it("changes when any value does", () => {
    const a = [{ start: "2026-12-01", cents: 1 }];
    expect(seriesKey(a)).not.toBe(seriesKey([{ start: "2026-12-01", cents: 2 }]));
    expect(seriesKey(a)).toBe(seriesKey([{ start: "2026-12-01", cents: 1 }]));
  });
});

describe("describePeak and trendDescription", () => {
  const weeks: TrendPoint[] = [
    { start: "2026-11-29", cents: 0 },
    { start: "2026-12-06", cents: 41200 },
    { start: "2026-12-13", cents: 12550 },
  ];

  it("names the peak week or month", () => {
    expect(describePeak(weeks, "week", "2026-12-03")).toBe("Highest: $412.00, week of Dec 6");
    expect(describePeak([{ start: "2027-03-01", cents: 15449 }], "month", "2026-12-03")).toBe(
      "Highest: $154.49, March 2027",
    );
    expect(describePeak([{ start: "2026-12-01", cents: 0 }], "month", "2026-12-03")).toBeNull();
  });

  it("reads every nonzero point, then the peak, with the year when it differs", () => {
    expect(trendDescription(weeks, "week", "2026-12-03")).toBe(
      "3 weeks from Nov 29. week of Dec 6, $412.00; week of Dec 13, $125.50. Highest: $412.00, week of Dec 6.",
    );
    expect(trendDescription([{ start: "2027-01-03", cents: 100 }], "week", "2026-12-03")).toContain("Jan 3, 2027");
  });

  it("says when nothing is due", () => {
    expect(trendDescription(weeks.map((w) => ({ ...w, cents: 0 })), "week", "2026-12-03")).toBe(
      "3 weeks from Nov 29: nothing due.",
    );
    expect(trendDescription([], "month", "2026-12-03")).toBe("No data.");
  });
});

describe("trendEnds", () => {
  it("labels the first and last week or month", () => {
    expect(trendEnds(weeklyDue([], "2026-12-03"), "week", "2026-12-03")).toEqual(["This week", "Week of Jan 17, 2027"]);
    expect(trendEnds(weeklyDue([], "2026-03-03"), "week", "2026-03-03")).toEqual(["This week", "Week of Apr 19"]);
    expect(trendEnds(monthlyCharges([], "2026-12-03"), "month", "2026-12-03")).toEqual(["This month", "Nov 2027"]);
    expect(trendEnds([], "week", "2026-12-03")).toEqual(["", ""]);
  });
});
