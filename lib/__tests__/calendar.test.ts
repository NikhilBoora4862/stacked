import { describe, expect, it } from "vitest";
import {
  buildCalendarMonth,
  groupByDate,
  monthGrid,
  parseMonthParam,
  paymentTone,
  shiftMonth,
  startOfMonthISO,
  toMonthParam,
  type CalendarMonth,
  MONTH_SLIDE_PX,
  monthKeyframes,
  monthMotion,
} from "@/lib/calendar";
import { buildDashboard, type DuePayment } from "@/lib/dashboard";
import { dayOfWeek } from "@/lib/dates";
import { generatePayments } from "@/lib/schedule";
import type { Payment, PaymentStatus, Plan } from "@/lib/types";

// Monday. Its week starts Sunday 2026-11-29.
const TODAY = "2026-11-30";

function plan(id: string, overrides: Partial<Plan> = {}): Plan {
  return {
    id,
    provider: "afterpay",
    merchant: `Store ${id}`,
    purchaseCents: 10000,
    planType: "pay_in_4",
    startDate: "2026-11-01",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    createdAt: "2026-11-01T12:00:00.000Z",
    ...overrides,
  };
}

function pay(
  planId: string,
  index: number,
  dueDate: string,
  amountCents: number,
  status: PaymentStatus = "upcoming",
): Payment {
  return { id: `${planId}-${index}`, planId, dueDate, amountCents, status };
}

function item(p: Plan, payments: Payment[]) {
  return { plan: p, payments };
}

function due(merchant: string, dueDate: string): DuePayment {
  return {
    payment: pay(merchant, 0, dueDate, 100),
    planId: merchant,
    merchant,
    provider: "klarna",
  };
}

function day(m: CalendarMonth, date: string) {
  const d = m.weeks.flatMap((w) => w.days).find((x) => x.date === date);
  if (!d) throw new Error(`${date} not in grid`);
  return d;
}

function week(m: CalendarMonth, weekStart: string) {
  const w = m.weeks.find((x) => x.weekStart === weekStart);
  if (!w) throw new Error(`week ${weekStart} not in grid`);
  return w;
}

describe("monthGrid", () => {
  function expectWellFormed(rows: string[][]) {
    for (const row of rows) {
      expect(row).toHaveLength(7);
      expect(dayOfWeek(row[0])).toBe(0);
    }
    const flat = rows.flat();
    expect(new Set(flat).size).toBe(flat.length);
  }

  it("fits Feb 2026 (starts Sunday, 28 days) in 4 rows with no spill-over", () => {
    const rows = monthGrid("2026-02-14");
    expectWellFormed(rows);
    expect(rows).toHaveLength(4);
    expect(rows[0][0]).toBe("2026-02-01");
    expect(rows[3][6]).toBe("2026-02-28");
  });

  it("pads Dec 2026 with leading Nov and trailing Jan days in 5 rows", () => {
    const rows = monthGrid("2026-12-01");
    expectWellFormed(rows);
    expect(rows).toHaveLength(5);
    expect(rows[0].slice(0, 3)).toEqual([
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
    ]);
    expect(rows[4].slice(4)).toEqual([
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });

  it("needs 6 rows for Aug 2026 (31 days starting Saturday)", () => {
    const rows = monthGrid("2026-08-31");
    expectWellFormed(rows);
    expect(rows).toHaveLength(6);
    expect(rows[0][0]).toBe("2026-07-26");
    expect(rows[0][6]).toBe("2026-08-01");
    expect(rows[5]).toContain("2026-08-31");
    expect(rows[5][6]).toBe("2026-09-05");
  });

  it("includes Feb 29 in a leap year (2028)", () => {
    const rows = monthGrid("2028-02-10");
    expectWellFormed(rows);
    expect(rows).toHaveLength(5);
    expect(rows[0].slice(0, 3)).toEqual([
      "2028-01-30",
      "2028-01-31",
      "2028-02-01",
    ]);
    expect(rows[4].slice(2)).toEqual([
      "2028-02-29",
      "2028-03-01",
      "2028-03-02",
      "2028-03-03",
      "2028-03-04",
    ]);
  });

  it("ends Feb on the 28th in a non-leap year (2027)", () => {
    const rows = monthGrid("2027-02-01");
    expectWellFormed(rows);
    expect(rows).toHaveLength(5);
    expect(rows.flat()).not.toContain("2027-02-29");
    expect(rows[4][0]).toBe("2027-02-28");
    expect(rows[4][1]).toBe("2027-03-01");
  });
});

describe("shiftMonth / startOfMonthISO", () => {
  it("returns the 1st without clamping surprises from the 31st", () => {
    expect(shiftMonth("2027-01-31", 1)).toBe("2027-02-01");
  });

  it("crosses year boundaries both ways", () => {
    expect(shiftMonth("2026-12-15", 1)).toBe("2027-01-01");
    expect(shiftMonth("2027-01-15", -1)).toBe("2026-12-01");
    expect(shiftMonth("2026-11-30", -12)).toBe("2025-11-01");
    expect(shiftMonth("2026-11-30", 0)).toBe("2026-11-01");
  });

  it("rejects invalid dates", () => {
    expect(() => startOfMonthISO("2026-02-30")).toThrow();
  });
});

describe("parseMonthParam / toMonthParam", () => {
  const today = "2026-11-30";

  it.each([
    ["2026-12", "2026-12-01"],
    ["2027-01", "2027-01-01"],
    ["2024-02", "2024-02-01"],
    ["2026-11", "2026-11-01"],
  ])("reads %s as %s", (value, expected) => {
    expect(parseMonthParam(value, today)).toBe(expected);
  });

  it.each([
    [null],
    [undefined],
    [""],
    ["2026-13"],
    ["2026-00"],
    ["2026-1"],
    ["26-12"],
    ["2026-12-01"],
    ["2026-12x"],
    [" 2026-12"],
    ["abc"],
    ["2026/12"],
  ])("falls back to the current month for %j", (value) => {
    expect(parseMonthParam(value, today)).toBe("2026-11-01");
  });

  it("formats an anchor as YYYY-MM", () => {
    expect(toMonthParam("2026-12-01")).toBe("2026-12");
    expect(toMonthParam("2027-01-31")).toBe("2027-01");
  });

  it("round-trips through the URL value", () => {
    for (const anchor of ["2026-01-01", "2026-12-01", "2028-02-01"]) {
      expect(parseMonthParam(toMonthParam(anchor), today)).toBe(anchor);
    }
  });
});

describe("groupByDate", () => {
  it("returns an empty map for no payments", () => {
    expect(groupByDate([]).size).toBe(0);
  });

  it("groups by due date and sorts each day by merchant", () => {
    const map = groupByDate([
      due("Zara", "2026-12-04"),
      due("Nike", "2026-12-05"),
      due("Apple", "2026-12-04"),
    ]);
    expect([...map.keys()].sort()).toEqual(["2026-12-04", "2026-12-05"]);
    expect(map.get("2026-12-04")!.map((d) => d.merchant)).toEqual([
      "Apple",
      "Zara",
    ]);
  });
});

describe("paymentTone", () => {
  it.each<[PaymentStatus, string, string]>([
    ["paid", "2026-11-01", "paid"],
    ["missed", "2026-11-01", "overdue"],
    ["missed", "2026-12-15", "overdue"],
    ["upcoming", "2026-11-29", "overdue"],
    ["upcoming", TODAY, "upcoming"],
    ["upcoming", "2026-12-15", "upcoming"],
  ])("%s due %s → %s", (status, dueDate, tone) => {
    expect(paymentTone(pay("a", 0, dueDate, 100, status), TODAY)).toBe(tone);
  });
});

describe("buildCalendarMonth", () => {
  it("labels the month and handles no plans", () => {
    const m = buildCalendarMonth([], "2026-12-20", TODAY);
    expect(m.month).toBe("2026-12");
    expect(m.label).toBe("December 2026");
    expect(m.weeks).toHaveLength(5);
    expect(m.weeks.every((w) => w.stacked === undefined)).toBe(true);
    expect(
      m.weeks.flatMap((w) => w.days).every((d) => d.payments.length === 0),
    ).toBe(true);
  });

  it("shows what's left after an extra payment, and drops covered ones", () => {
    const a = plan("a");
    const m = buildCalendarMonth(
      [
        item(a, [
          pay("a", 0, "2026-12-01", 2500, "paid"),
          { ...pay("a", 1, "2026-12-15", 1500), scheduledCents: 2500 },
          {
            ...pay("a", 2, "2026-12-29", 0, "paid"),
            scheduledCents: 2500,
            coveredByExtra: true,
          },
        ]),
      ],
      "2026-12-01",
      TODAY,
    );
    expect(day(m, "2026-12-15").unpaidCents).toBe(1500);
    expect(day(m, "2026-12-15").payments[0].index).toBe(1);
    expect(day(m, "2026-12-29").payments).toEqual([]);
    expect(day(m, "2026-12-01").payments).toHaveLength(1);
  });

  it("marks in-month days and exactly one today", () => {
    const m = buildCalendarMonth([], TODAY, TODAY);
    const days = m.weeks.flatMap((w) => w.days);
    expect(days.filter((d) => d.isToday).map((d) => d.date)).toEqual([TODAY]);
    expect(day(m, "2026-11-01").inMonth).toBe(true);
    expect(day(m, "2026-12-01").inMonth).toBe(false);
  });

  it("places payments on their due dates, including leading/trailing days", () => {
    const a = plan("a", { merchant: "Nike" });
    const m = buildCalendarMonth(
      [
        item(a, [
          pay("a", 0, "2026-11-30", 2500), // leading day of Dec grid
          pay("a", 1, "2026-12-14", 2500),
          pay("a", 2, "2027-01-02", 2500), // trailing day
        ]),
      ],
      "2026-12-01",
      TODAY,
    );
    expect(day(m, "2026-11-30").payments.map((p) => p.payment.id)).toEqual([
      "a-0",
    ]);
    expect(day(m, "2026-11-30").inMonth).toBe(false);
    expect(day(m, "2026-12-14").payments[0]).toMatchObject({
      merchant: "Nike",
      provider: "afterpay",
      planId: "a",
      index: 1,
      tone: "upcoming",
    });
    expect(day(m, "2027-01-02").payments[0].index).toBe(2);
  });

  it("totals only unpaid payments per day and tones each one", () => {
    const a = plan("a");
    const b = plan("b", { provider: "klarna" });
    const c = plan("c", { provider: "zip" });
    const m = buildCalendarMonth(
      [
        item(a, [pay("a", 0, "2026-11-20", 1000, "paid")]),
        item(b, [pay("b", 0, "2026-11-20", 2550, "missed")]),
        item(c, [pay("c", 0, "2026-11-20", 333)]),
      ],
      TODAY,
      TODAY,
    );
    const d = day(m, "2026-11-20");
    expect(d.unpaidCents).toBe(2883);
    expect(d.payments.map((p) => p.tone)).toEqual([
      "paid",
      "overdue",
      "overdue",
    ]);
  });

  it("shows a fully paid-off plan's payments, owing nothing", () => {
    const p = plan("a");
    const payments = generatePayments(p).map((x) => ({
      ...x,
      status: "paid" as const,
    }));
    const m = buildCalendarMonth([item(p, payments)], "2026-11-01", TODAY);
    const days = m.weeks
      .flatMap((w) => w.days)
      .filter((d) => d.payments.length);
    expect(days.length).toBe(3); // Nov 1, 15, 29 (Dec 13 is next month)
    expect(days.every((d) => d.unpaidCents === 0)).toBe(true);
    expect(m.weeks.every((w) => !w.stacked)).toBe(true);
  });

  describe("stacked weeks", () => {
    it("flags the current week, matching the dashboard", () => {
      const items = [
        item(plan("a"), [pay("a", 0, "2026-12-01", 2500)]),
        item(plan("b"), [pay("b", 0, "2026-12-04", 4000)]),
      ];
      const m = buildCalendarMonth(items, "2026-12-01", TODAY);
      const w = week(m, "2026-11-29");
      expect(w.stacked).toMatchObject({
        weekStart: "2026-11-29",
        totalCents: 6500,
      });
      expect(w.stacked!.label).toBe(
        buildDashboard(items, TODAY).stackedWeeks[0].label,
      );
      expect(m.weeks.filter((x) => x.stacked)).toHaveLength(1);
      // The same week, seen from November's grid.
      expect(
        week(buildCalendarMonth(items, TODAY, TODAY), "2026-11-29").stacked,
      ).toBeDefined();
    });

    it("flags a week 3+ months out, beyond the dashboard horizon", () => {
      const items = [
        item(plan("a"), [pay("a", 0, "2027-03-10", 2500)]),
        item(plan("b"), [pay("b", 0, "2027-03-12", 2500)]),
      ];
      expect(buildDashboard(items, TODAY).stackedWeeks).toEqual([]);
      const m = buildCalendarMonth(items, "2027-03-01", TODAY);
      expect(week(m, "2027-03-07").stacked?.totalCents).toBe(5000);
    });

    it("flags a past week with overdue (missed or unpaid) payments", () => {
      const items = [
        item(plan("a"), [pay("a", 0, "2026-11-10", 2500, "missed")]),
        item(plan("b"), [pay("b", 0, "2026-11-12", 2500)]),
      ];
      const m = buildCalendarMonth(items, TODAY, TODAY);
      expect(week(m, "2026-11-08").stacked).toBeDefined();
    });

    it("ignores a week with one payment, or two where one is paid", () => {
      const items = [
        item(plan("a"), [
          pay("a", 0, "2026-12-08", 2500),
          pay("a", 1, "2026-12-15", 2500, "paid"),
        ]),
        item(plan("b"), [pay("b", 0, "2026-12-17", 2500)]),
      ];
      const m = buildCalendarMonth(items, "2026-12-01", TODAY);
      expect(m.weeks.every((w) => !w.stacked)).toBe(true);
    });
  });
});

describe("monthMotion and monthKeyframes", () => {
  it("slides the grid in the direction pressed", () => {
    expect(monthMotion("next")).toBe("from-right");
    expect(monthMotion("prev")).toBe("from-left");
    expect(monthKeyframes("from-right")[0]).toEqual({
      opacity: 0,
      transform: `translateX(${MONTH_SLIDE_PX}px)`,
    });
    expect(monthKeyframes("from-left")[0].transform).toBe("translateX(-16px)");
  });

  it("only fades for Today and other jumps (links, the back button)", () => {
    expect(monthMotion("jump")).toBe("fade");
    expect(monthMotion(null)).toBe("fade");
    expect(monthKeyframes("fade")[0].transform).toBe("translateX(0px)");
  });

  it("always ends in place, fully shown", () => {
    for (const m of ["from-right", "from-left", "fade"] as const) {
      expect(monthKeyframes(m).at(-1)).toEqual({ opacity: 1, transform: "translateX(0px)" });
    }
  });
});
