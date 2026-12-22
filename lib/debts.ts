import { cardNote, cardSchedule } from "./cards";
import { addDaysISO, addMonthsISO, compareISO } from "./dates";
import { loanSchedule, standing, type DebtRow, type DebtSchedule, type DebtStanding, type Extras } from "./loans";
import { billDates } from "./bills";
import type { Bill, Debt, DebtType, ISODate, LoanDebt } from "./types";

/*
 * Loans and cards as the app shows them: one shape for every type, on top
 * of the math in lib/loans.ts and lib/cards.ts. Pure.
 */

export const DEBT_TYPES: { value: DebtType; label: string }[] = [
  { value: "mortgage", label: "Mortgage" },
  { value: "auto", label: "Car loan" },
  { value: "student", label: "Student loan" },
  { value: "personal", label: "Personal loan" },
  { value: "card", label: "Credit card" },
];

export function debtTypeLabel(type: DebtType): string {
  return DEBT_TYPES.find((t) => t.value === type)?.label ?? type;
}

export function isLoan(debt: Debt): debt is LoanDebt {
  return debt.type !== "card";
}

/** Under every result that's worked out from a loan or card. */
export const ESTIMATE_NOTE = "Estimates. Your lender's statement is the final word.";

export interface DebtPlan extends DebtSchedule {
  /** What's sent each month, escrow and PMI included. A card's first payment. */
  monthlyPaymentCents: number;
  /** The payment without escrow, PMI or extras. */
  basePaymentCents: number;
  /** Shown in place of a payoff date: "This payment never pays it off". */
  note: string | null;
}

/** The debt's own extra payments. */
export function debtExtras(debt: Debt): Extras {
  return { monthly: debt.monthlyExtras, lumpSums: debt.lumpSums };
}

/** A debt's whole schedule, with its saved extra payments or with `extras`. */
export function debtSchedule(debt: Debt, extras: Extras = debtExtras(debt)): DebtPlan {
  if (isLoan(debt)) {
    const s = loanSchedule(
      {
        principalCents: debt.amountCents,
        aprPercent: debt.aprPercent,
        termMonths: debt.termMonths,
        startDate: debt.startDate,
        paymentDay: debt.paymentDay,
        escrowCents: debt.escrowCents,
        pmiCents: debt.pmiCents,
      },
      extras,
    );
    return { ...s, note: null };
  }
  const s = cardSchedule(
    {
      balanceCents: debt.amountCents,
      aprPercent: debt.aprPercent,
      payment: debt.payment,
      startDate: debt.startDate,
      paymentDay: debt.paymentDay,
    },
    extras,
  );
  return { ...s, basePaymentCents: s.monthlyPaymentCents, note: cardNote(s) };
}

export interface DebtSummary extends DebtStanding {
  debt: Debt;
  schedule: DebtPlan;
  payoffDate: ISODate | null;
  note: string | null;
  paidOff: boolean;
  /** What the next payment comes to, extras included; 0 once paid off. */
  paymentCents: number;
  /** How much of the starting amount is paid, 0–100. */
  percentPaid: number;
}

export function summarizeDebt(debt: Debt, today: ISODate): DebtSummary {
  const schedule = debtSchedule(debt);
  const at = standing(schedule, today, debt.lumpSums);
  const paid = Math.min(schedule.startCents, Math.max(0, schedule.startCents - at.balanceCents));
  return {
    debt,
    schedule,
    ...at,
    payoffDate: schedule.payoffDate,
    note: schedule.note,
    paidOff: at.balanceCents === 0,
    paymentCents: at.balanceCents === 0 ? 0 : (at.next?.paymentCents ?? 0),
    percentPaid: (paid * 100) / schedule.startCents,
  };
}

/** What's still open first, the largest balance at the top; paid off last. */
export function sortDebts(debts: DebtSummary[]): DebtSummary[] {
  return [...debts].sort(
    (a, b) =>
      Number(a.paidOff) - Number(b.paidOff) ||
      b.balanceCents - a.balanceCents ||
      a.debt.name.localeCompare(b.debt.name),
  );
}

export interface DebtTotals {
  owedCents: number;
  /** The next payment of each open debt, added up. */
  monthlyCents: number;
  openCount: number;
  /** The soonest payment due. */
  next: { summary: DebtSummary; row: DebtRow } | null;
}

export function debtTotals(debts: DebtSummary[]): DebtTotals {
  const open = debts.filter((d) => !d.paidOff);
  let next: DebtTotals["next"] = null;
  for (const summary of open) {
    const row = summary.next;
    if (row && row.paymentCents > 0 && (!next || compareISO(row.date, next.row.date) < 0)) next = { summary, row };
  }
  return {
    owedCents: open.reduce((s, d) => s + d.balanceCents, 0),
    monthlyCents: open.reduce((s, d) => s + d.paymentCents, 0),
    openCount: open.length,
    next,
  };
}

// ---------------------------------------------------------------------------
// The schedule table, by year
// ---------------------------------------------------------------------------

export interface ScheduleYear {
  year: string;
  rows: DebtRow[];
  paymentCents: number;
  principalCents: number;
  interestCents: number;
  /** At the end of the year. */
  balanceCents: number;
}

export function scheduleByYear(rows: DebtRow[]): ScheduleYear[] {
  const years: ScheduleYear[] = [];
  for (const row of rows) {
    const year = row.date.slice(0, 4);
    let y = years.at(-1);
    if (y?.year !== year) {
      y = { year, rows: [], paymentCents: 0, principalCents: 0, interestCents: 0, balanceCents: 0 };
      years.push(y);
    }
    y.rows.push(row);
    y.paymentCents += row.paymentCents;
    y.principalCents += row.principalCents;
    y.interestCents += row.interestCents;
    y.balanceCents = row.balanceCents;
  }
  return years;
}

// ---------------------------------------------------------------------------
// What's due when: for the calendar, the .ics file and the paycheck chart
// ---------------------------------------------------------------------------

export interface DueItem {
  /** "debt-<id>-2027-01-05": the same every time it's worked out. */
  id: string;
  kind: "loan" | "card" | "bill";
  /** The debt's or bill's id. */
  sourceId: string;
  name: string;
  date: ISODate;
  amountCents: number;
}

/** Every loan payment, card payment and bill due from `start` through `end`, soonest first. */
export function dueItems(debts: Debt[], bills: Bill[], start: ISODate, end: ISODate): DueItem[] {
  const out: DueItem[] = [];
  for (const debt of debts) {
    for (const row of debtSchedule(debt).rows) {
      if (row.date > end) break;
      if (row.date < start || row.paymentCents === 0) continue;
      out.push({
        id: `debt-${debt.id}-${row.date}`,
        kind: isLoan(debt) ? "loan" : "card",
        sourceId: debt.id,
        name: debt.name,
        date: row.date,
        amountCents: row.paymentCents,
      });
    }
  }
  for (const bill of bills) {
    for (const date of billDates(bill, start, end)) {
      out.push({
        id: `bill-${bill.id}-${date}`,
        kind: "bill",
        sourceId: bill.id,
        name: bill.name,
        date,
        amountCents: bill.amountCents,
      });
    }
  }
  return out.sort((a, b) => compareISO(a.date, b.date) || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
}

/**
 * What's due from a check: from its payday until the day before the next.
 * The paycheck chart, the "Left from" tile and Can I afford it? all count
 * loans and bills with this, so their numbers agree to the cent.
 */
export function dueFromCheck(
  { debts = [], bills = [] }: { debts?: Debt[]; bills?: Bill[] },
  check: { payDate: ISODate; nextPayDate: ISODate },
): DueItem[] {
  return dueItems(debts, bills, check.payDate, addDaysISO(check.nextPayDate, -1));
}

export const dueTotal = (items: DueItem[]) => items.reduce((s, d) => s + d.amountCents, 0);

/** One loan, card or bill, and what it comes to. */
export interface DueSource {
  id: string;
  name: string;
  kind: DueItem["kind"];
  cents: number;
}

/** Due items added up by loan, card or bill, largest first. */
export function dueBySource(items: DueItem[]): DueSource[] {
  const sources = new Map<string, DueSource>();
  for (const d of items) {
    const id = `${d.kind}-${d.sourceId}`;
    const cents = (sources.get(id)?.cents ?? 0) + d.amountCents;
    sources.set(id, { id, name: d.name, kind: d.kind, cents });
  }
  return [...sources.values()].sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));
}

/** The last day a year of payments covers, from `today`. */
export function yearAhead(today: ISODate): ISODate {
  return addMonthsISO(today, 12);
}
