import { describe, expect, it } from "vitest";
import {
  inPlanTab,
  needsAttention,
  parsePlanTab,
  planTabCounts,
  sortPlansForList,
  staggerStep,
} from "@/lib/plan-payments";
import type { Payment, PaymentStatus } from "@/lib/types";

const TODAY = "2026-12-01";

function pay(dueDate: string, status: PaymentStatus = "upcoming"): Payment {
  return {
    id: `${dueDate}-${status}`,
    planId: "x",
    dueDate,
    amountCents: 1000,
    status,
  };
}

const item = (name: string, payments: Payment[]) => ({ name, payments });

describe("needsAttention", () => {
  it("is true for an unpaid payment due before today", () => {
    expect(needsAttention([pay("2026-11-25")], TODAY)).toBe(true);
  });

  it("is true for a payment marked missed, whatever its date", () => {
    expect(needsAttention([pay("2026-12-20", "missed")], TODAY)).toBe(true);
  });

  it("is false when past payments are paid and the rest are upcoming", () => {
    expect(
      needsAttention([pay("2026-11-25", "paid"), pay("2026-12-09")], TODAY),
    ).toBe(false);
  });

  it("does not count a payment due today as overdue", () => {
    expect(needsAttention([pay(TODAY)], TODAY)).toBe(false);
  });
});

describe("sortPlansForList", () => {
  it("puts plans that need attention first, then soonest next payment, then paid off", () => {
    const items = [
      item("paidOff", [pay("2026-10-01", "paid")]),
      item("later", [pay("2026-12-22")]),
      item("pastDue", [pay("2026-11-25"), pay("2026-12-09")]),
      item("sooner", [pay("2026-11-20", "paid"), pay("2026-12-03")]),
      item("missed", [pay("2026-12-15", "missed")]),
    ];
    expect(sortPlansForList(items, TODAY).map((i) => i.name)).toEqual([
      "pastDue",
      "missed",
      "sooner",
      "later",
      "paidOff",
    ]);
  });

  it("keeps the incoming order for ties", () => {
    const items = [
      item("a", [pay("2026-12-09")]),
      item("b", [pay("2026-12-09")]),
      item("c", [pay("2026-10-01", "paid")]),
      item("d", [pay("2026-10-02", "paid")]),
    ];
    expect(sortPlansForList(items, TODAY).map((i) => i.name)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });

  it("does not change the array it was given", () => {
    const items = [item("later", [pay("2026-12-22")]), item("sooner", [pay("2026-12-03")])];
    sortPlansForList(items, TODAY);
    expect(items.map((i) => i.name)).toEqual(["later", "sooner"]);
  });
});

describe("plan tabs", () => {
  const active = [pay("2026-11-25", "paid"), pay("2026-12-09")];
  const late = [pay("2026-11-25"), pay("2026-12-09")];
  const missed = [pay("2026-12-20", "missed")];
  const done = [pay("2026-11-25", "paid"), pay("2026-11-30", "paid")];

  it("Upcoming has every plan with something left to pay, overdue ones too", () => {
    expect([active, late, missed, done].map((p) => inPlanTab(p, "upcoming", TODAY))).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it("Paid has paid-off plans; Overdue has past-due or missed ones", () => {
    expect([active, late, missed, done].map((p) => inPlanTab(p, "paid", TODAY))).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect([active, late, missed, done].map((p) => inPlanTab(p, "overdue", TODAY))).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it("counts each tab", () => {
    const items = [active, late, missed, done].map((payments) => ({ payments }));
    expect(planTabCounts(items, TODAY)).toEqual({ upcoming: 3, paid: 1, overdue: 2 });
    expect(planTabCounts([], TODAY)).toEqual({ upcoming: 0, paid: 0, overdue: 0 });
  });

  it("reads the tab from the URL, defaulting to Upcoming", () => {
    expect(parsePlanTab("paid")).toBe("paid");
    expect(parsePlanTab("overdue")).toBe("overdue");
    expect(parsePlanTab(null)).toBe("upcoming");
    expect(parsePlanTab("PAID")).toBe("upcoming");
  });

  it("staggers at most 8 rows", () => {
    expect([0, 1, 7, 8, 20, -1].map((i) => staggerStep(i))).toEqual([0, 1, 7, 7, 7, 0]);
  });
});
