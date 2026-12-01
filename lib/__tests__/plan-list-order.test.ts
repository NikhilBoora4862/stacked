import { describe, expect, it } from "vitest";
import { needsAttention, sortPlansForList } from "@/lib/plan-payments";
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
