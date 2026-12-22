import { describe, expect, it } from "vitest";
import { billDates, billsMonthlyCents, nextBillDate, sortBills } from "@/lib/bills";
import { NEVER_PAID_OFF } from "@/lib/cards";
import { debtSchedule, debtTotals, dueItems, scheduleByYear, sortDebts, summarizeDebt } from "@/lib/debts";
import type { Bill, CardDebt, LoanDebt } from "@/lib/types";

const TODAY = "2026-12-22";
const car: LoanDebt = {
  id: "car",
  type: "auto",
  name: "Honda Civic",
  amountCents: 25_000_00,
  aprPercent: 6,
  termMonths: 60,
  startDate: "2025-01-10",
  paymentDay: 5,
  monthlyExtras: [],
  lumpSums: [],
  createdAt: "2026-12-01T00:00:00.000Z",
};
const card: CardDebt = {
  id: "card",
  type: "card",
  name: "Card",
  amountCents: 1_000_00,
  aprPercent: 24,
  startDate: TODAY,
  paymentDay: 28,
  payment: { kind: "minimum" },
  monthlyExtras: [],
  lumpSums: [],
  createdAt: "2026-12-02T00:00:00.000Z",
};
const bill = (patch: Partial<Bill> = {}): Bill => ({
  id: "b",
  name: "Rent",
  amountCents: 900_00,
  frequency: "monthly",
  dueDate: "2026-10-31",
  category: "housing",
  createdAt: "2026-12-01T00:00:00.000Z",
  ...patch,
});

describe("summarizeDebt", () => {
  it("a car loan, partway", () => {
    const s = summarizeDebt(car, TODAY);
    expect(s.paidCount).toBe(23);
    expect(s.paymentCents).toBe(483_32);
    expect(s.payoffDate).toBe("2030-01-05");
    expect(s.balanceCents).toBe(s.schedule.rows[22].balanceCents);
    expect(s.percentPaid).toBeCloseTo(((25_000_00 - s.balanceCents) * 100) / 25_000_00, 5);
    expect(s.note).toBeNull();
    expect(s.paidOff).toBe(false);
  });

  it("a card's next payment is its minimum, and one that never ends says so", () => {
    expect(summarizeDebt(card, TODAY).paymentCents).toBe(30_00);
    const stuck = summarizeDebt({ ...card, payment: { kind: "fixed", cents: 15_00 } }, TODAY);
    expect(stuck.note).toBe(NEVER_PAID_OFF);
    expect(stuck.payoffDate).toBeNull();
    // The balance grows, so nothing has been paid off.
    expect(summarizeDebt({ ...card, startDate: "2026-01-01", payment: { kind: "fixed", cents: 15_00 } }, TODAY).percentPaid).toBe(0);
  });

  it("paid off: nothing owed and no next payment", () => {
    const s = summarizeDebt(car, "2031-01-01");
    expect(s).toMatchObject({ paidOff: true, balanceCents: 0, paymentCents: 0, percentPaid: 100, next: null });
  });
});

describe("sortDebts and debtTotals", () => {
  const all = [summarizeDebt(card, TODAY), summarizeDebt({ ...car, id: "old", startDate: "2015-01-01" }, TODAY), summarizeDebt(car, TODAY)];

  it("largest balance first, paid off last", () => {
    expect(sortDebts(all).map((s) => s.debt.id)).toEqual(["car", "card", "old"]);
  });

  it("adds up only what's open, and finds the soonest payment", () => {
    const t = debtTotals(all);
    expect(t.openCount).toBe(2);
    expect(t.owedCents).toBe(all[0].balanceCents + all[2].balanceCents);
    expect(t.monthlyCents).toBe(30_00 + 483_32);
    expect(t.next?.row.date).toBe("2026-12-28");
    expect(debtTotals([]).next).toBeNull();
  });
});

describe("scheduleByYear", () => {
  it("splits the rows by calendar year and adds each up", () => {
    const { rows, totalInterestCents } = debtSchedule(car);
    const years = scheduleByYear(rows);
    expect(years.map((y) => [y.year, y.rows.length])).toEqual([
      ["2025", 11], ["2026", 12], ["2027", 12], ["2028", 12], ["2029", 12], ["2030", 1],
    ]);
    expect(years.reduce((s, y) => s + y.interestCents, 0)).toBe(totalInterestCents);
    expect(years.reduce((s, y) => s + y.principalCents, 0)).toBe(25_000_00);
    expect(years.at(-1)!.balanceCents).toBe(0);
  });
});

describe("bills", () => {
  it("a bill on the 31st clamps and comes back", () => {
    expect(billDates(bill(), "2027-01-01", "2027-04-30")).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });

  it("weekly, quarterly and yearly, from any day", () => {
    expect(billDates(bill({ frequency: "weekly", dueDate: "2026-12-01" }), TODAY, "2027-01-05")).toEqual([
      "2026-12-22", "2026-12-29", "2027-01-05",
    ]);
    expect(billDates(bill({ frequency: "quarterly", dueDate: "2025-11-30" }), TODAY, "2027-06-01")).toEqual(["2027-02-28", "2027-05-30"]);
    expect(nextBillDate(bill({ frequency: "yearly", dueDate: "2024-02-29" }), TODAY)).toBe("2027-02-28");
  });

  it("isn't due before the date it was given", () => {
    expect(billDates(bill({ dueDate: "2027-03-01" }), TODAY, "2027-03-15")).toEqual(["2027-03-01"]);
    expect(nextBillDate(bill({ dueDate: "2027-03-01" }), TODAY)).toBe("2027-03-01");
  });

  it("averages to a month", () => {
    expect(
      billsMonthlyCents([bill({ amountCents: 100_00 }), bill({ amountCents: 30_00, frequency: "quarterly" }), bill({ amountCents: 120_00, frequency: "yearly" }), bill({ amountCents: 12_00, frequency: "weekly" })]),
    ).toBe(100_00 + 10_00 + 10_00 + 52_00);
    expect(billsMonthlyCents([])).toBe(0);
  });

  it("sorts by what's due next", () => {
    const list = [bill({ id: "a", dueDate: "2026-10-20" }), bill({ id: "b", dueDate: "2026-10-25" })];
    expect(sortBills(list, TODAY).map((b) => b.id)).toEqual(["b", "a"]);
  });
});

describe("dueItems", () => {
  it("lists loan payments, card payments and bills by date, with stable ids", () => {
    const items = dueItems([car, card], [bill()], TODAY, "2027-01-31");
    expect(items.map((i) => [i.id, i.kind, i.amountCents])).toEqual([
      ["debt-card-2026-12-28", "card", 30_00],
      ["bill-b-2026-12-31", "bill", 900_00],
      ["debt-car-2027-01-05", "loan", 483_32],
      ["debt-card-2027-01-28", "card", expect.any(Number)],
      ["bill-b-2027-01-31", "bill", 900_00],
    ]);
  });

  it("stops when a loan is paid off", () => {
    expect(dueItems([car], [], "2030-01-01", "2031-01-01").map((i) => i.date)).toEqual(["2030-01-05"]);
  });
});
