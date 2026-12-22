import { describe, expect, it } from "vitest";
import { parseBackup, serializeBackup, buildBackupFile } from "@/lib/backup";
import { buildCalendarMonth } from "@/lib/calendar";
import { addDaysISO } from "@/lib/dates";
import { debtTotals, summarizeDebt } from "@/lib/debts";
import { buildDemoData, demoItems } from "@/lib/demo";
import { calendarEvents, serializeCalendar } from "@/lib/ics";
import { flowBar, flowLayout, flowNodeLabel, flowPath, flowSummary, paycheckFlow, type PaycheckFlow } from "@/lib/paycheck-flow";
import type { Bill, Debt } from "@/lib/types";

const TODAY = "2026-12-01";
const demo = buildDemoData(TODAY);
const { items, paySchedule } = demoItems(TODAY);
const debts = demo.debts!;
const bills = demo.bills!;
const flowOf = (d: Debt[] = debts, b: Bill[] = bills): PaycheckFlow => paycheckFlow(items, paySchedule, TODAY, 2, { debts: d, bills: b });

function expectBalanced(f: PaycheckFlow) {
  expect(f.payCents + f.shortfallCents).toBe(f.bnplCents + f.loansCents + f.keptCents);
  for (const c of f.paychecks) {
    expect(c.netPayCents).toBe(c.bnplCents + c.loansCents + c.keptCents);
    expect(flowBar(c).reduce((s, p) => s + p.share, 0)).toBeCloseTo(100);
  }
  expect(f.loans.reduce((s, l) => s + l.cents, 0)).toBe(f.loansCents);
  // Every ribbon into and out of a middle node adds up to the node.
  const l = flowLayout(f, TODAY);
  for (const node of l.nodes.filter((x) => x.column === 1)) {
    expect(l.links.filter((x) => x.target === node.id).reduce((s, x) => s + x.cents, 0), node.id).toBe(node.cents);
    // Loans & bills ends at its node: nothing leaves it.
    if (node.id === "loans") expect(l.links.some((x) => x.source === "loans")).toBe(false);
    else expect(l.links.filter((x) => x.source === node.id).reduce((s, x) => s + x.cents, 0), node.id).toBe(node.cents);
  }
}

describe("the paycheck chart with loans and bills", () => {
  it("adds one node, after BNPL, and leaves BNPL's own numbers alone", () => {
    const f = flowOf();
    const without = paycheckFlow(items, paySchedule, TODAY);
    expect(f.bnplCents).toBe(without.bnplCents);
    expect(f.byProvider).toEqual(without.byProvider);
    expect(f.keptCents).toBe(without.keptCents - f.loansCents);
    expect(f.shortfallCents).toBe(0);
    expect(f.loans).toHaveLength(7);
    expectBalanced(f);
    const middle = flowLayout(f, TODAY).nodes.filter((n) => n.column === 1).map((n) => n.id);
    expect(middle).toEqual(["bnpl", "loans", "kept"]);
  });

  it("keeps BNPL and its providers on top, and Loans & bills out of the right column", () => {
    const f = flowOf();
    const l = flowLayout(f, TODAY);
    const top = (column: number) =>
      l.nodes.filter((n) => n.column === column).sort((a, b) => a.y - b.y);
    expect(top(1)[0]).toMatchObject({ id: "bnpl", y: 0 });
    expect(top(2).map((n) => n.kind)).toEqual([...f.byProvider.map(() => "provider"), "kept-out"]);
    // What's kept runs straight across, below the space beside Loans & bills.
    expect(top(2).at(-1)!.y).toBe(top(1).at(-1)!.y);
    expect(top(1)[1].band).toBeUndefined();
  });

  it("without any, the chart is what it was", () => {
    expect(flowLayout(flowOf([], []), TODAY).nodes.some((n) => n.id.startsWith("loans"))).toBe(false);
  });

  it("names what's in the node", () => {
    const f = flowOf();
    const l = flowLayout(f, TODAY);
    const node = l.nodes.find((n) => n.id === "loans")!;
    expect(node.label).toBe("Loans & bills");
    for (const x of f.loans) expect(flowNodeLabel(node)).toContain(x.name);
    expect(flowSummary(f, TODAY)).toContain("to loans and bills (First condo $");
    expect([...flowPath(l, { kind: "node", id: "loans" }).nodes].sort()).toEqual(["loans", "paycheck-0", "paycheck-1"]);
  });

  it("stays balanced when the checks can't cover it", () => {
    const rent: Bill = { ...bills[0], id: "rent", name: "Rent", amountCents: 1_500_00 };
    const f = flowOf(debts, [...bills, rent]);
    expect(f.shortfallCents).toBeGreaterThan(0);
    expectBalanced(f);
    const l = flowLayout(f, TODAY);
    expect(l.links.map((x) => x.id)).toContain("shortfall-loans");
    expect(l.links.map((x) => x.id)).not.toContain("shortfall-bnpl");
    // And with no BNPL at all.
    expectBalanced(paycheckFlow([], paySchedule, TODAY, 2, { debts, bills }));
  });

  it("counts a weekly bill each time it's due", () => {
    const weekly: Bill = { ...bills[0], frequency: "weekly", dueDate: "2026-12-04", amountCents: 10_00 };
    expect(flowOf([], [weekly]).loans).toMatchObject([{ cents: 40_00 }]);
  });
});

describe("the calendar", () => {
  it("puts payments and bills on their days, and leaves busy weeks to BNPL", () => {
    const plain = buildCalendarMonth(items, TODAY, TODAY);
    const month = buildCalendarMonth(items, TODAY, TODAY, { debts, bills });
    const days = month.weeks.flatMap((w) => w.days);
    const due = days.flatMap((d) => d.due);
    expect(new Set(due.map((d) => d.name))).toEqual(new Set([...debts, ...bills].map((x) => x.name)));
    for (const d of days) for (const x of d.due) expect(x.date).toBe(d.date);
    expect(month.weeks.map((w) => w.stacked)).toEqual(plain.weeks.map((w) => w.stacked));
    const day = days.find((d) => d.due.length > 0 && d.date >= TODAY)!;
    const before = plain.weeks.flatMap((w) => w.days).find((d) => d.date === day.date)!;
    expect(day.unpaidCents - before.unpaidCents).toBe(day.due.reduce((s, x) => s + x.amountCents, 0));
  });

  it("a day gone by isn't still to pay", () => {
    const month = buildCalendarMonth([], "2026-11-01", TODAY, { debts, bills: [] });
    const past = month.weeks.flatMap((w) => w.days).filter((d) => d.date < TODAY && d.due.length > 0);
    expect(past.length).toBeGreaterThan(0);
    for (const d of past) expect(d.unpaidCents).toBe(0);
  });
});

describe("the calendar file", () => {
  const events = calendarEvents({ items: [], subscriptions: [], debts, bills, today: TODAY });
  it("has a year of each, with a reminder the day before", () => {
    const titled = (t: string) => events.filter((e) => e.summary.startsWith(t));
    expect(titled("Bill · Electric $68.00").length).toBeGreaterThanOrEqual(12);
    expect(titled("Loan · First condo $").length).toBeGreaterThanOrEqual(12);
    expect(titled("Card · Everyday card $60.00").length).toBeGreaterThanOrEqual(12);
    expect(events.every((e) => e.alarmDaysBefore === 1)).toBe(true);
    expect(serializeCalendar(events, new Date(0)).match(/TRIGGER:-PT15H/g)).toHaveLength(events.length);
  });
  it("keeps the same ids on the next export", () => {
    const later = calendarEvents({ items: [], subscriptions: [], debts, bills, today: addDaysISO(TODAY, 1) });
    const ids = new Set(events.map((e) => e.uid));
    expect(ids.size).toBe(events.length);
    expect(later.filter((e) => e.date <= "2027-11-30").every((e) => ids.has(e.uid))).toBe(true);
  });
});

describe("the sample loans and bills", () => {
  const days = Array.from({ length: 400 }, (_, i) => addDaysISO("2026-01-01", i));
  it("are a mortgage, a car, a student loan, a card and three bills", () => {
    expect(debts.map((d) => d.type)).toEqual(["mortgage", "auto", "student", "card"]);
    expect(bills).toHaveLength(3);
    expect([...debts, ...bills].every((x) => x.id.startsWith("demo-"))).toBe(true);
    const parsed = parseBackup(serializeBackup(buildBackupFile(demo, "2026-12-01T12:00:00.000Z")));
    expect(parsed).toMatchObject({ ok: true, data: { debts, bills } });
  });
  it.each(days.filter((_, i) => i % 7 === 0).concat("2028-02-29", "2026-08-31", "2027-01-29"))(
    "fit the sample paychecks on %s: each is due once, and both checks cover it",
    (today) => {
      const d = buildDemoData(today);
      const s = demoItems(today);
      const f = paycheckFlow(s.items, s.paySchedule, today, 2, { debts: d.debts, bills: d.bills });
      expect(f.shortfallCents).toBe(0);
      expect(f.loans).toHaveLength(7);
      expect(f.loansCents).toBeLessThan(1_450_00);
      const sums = d.debts!.map((x) => summarizeDebt(x, today));
      for (const x of sums) {
        expect(x.payoffDate).not.toBeNull();
        expect(x.percentPaid).toBeGreaterThan(0);
        expect(x.paidOff).toBe(false);
      }
      expect(debtTotals(sums).openCount).toBe(4);
    },
  );
});
