import { debtSchedule } from "./debts";
import { defaultDebtValues, type DebtFormValues } from "./debt-form";
import { merchantKey } from "./merchants";
import { centsToDollarInput } from "./plan-form";
import type { StatementTransaction } from "./statement";
import type { Debt, DebtType, ISODate } from "./types";

/*
 * Loan and card payments on a statement, found by the lender's name. A
 * payment is money going out: the "payment received" on a card's own
 * statement is money coming in, and isn't one. Pure.
 */

interface Lender {
  re: RegExp;
  name: string;
  type: DebtType;
}

const LOANS: readonly Lender[] = [
  { re: /ROCKET (MORTGAGE|MTG)|QUICKEN LOANS/, name: "Rocket Mortgage", type: "mortgage" },
  { re: /MR\.? ?COOPER|NATIONSTAR/, name: "Mr. Cooper", type: "mortgage" },
  { re: /NAVIENT/, name: "Navient", type: "student" },
  { re: /NELNET/, name: "Nelnet", type: "student" },
  { re: /\bMOHELA\b/, name: "MOHELA", type: "student" },
  { re: /AIDVANTAGE/, name: "Aidvantage", type: "student" },
  { re: /\bALLY (AUTO|FINANCIAL|FINCL|PAYMT|PYMT|PMT)/, name: "Ally Auto", type: "auto" },
  { re: /TOYOTA (FINANCIAL|FIN\b|MOTOR CREDIT)|\bTFS (PAYMENT|PMT)/, name: "Toyota Financial", type: "auto" },
  { re: /CAPITAL ONE AUTO|CAP(ITAL)? ?ONE AUTO|\bCOAF\b/, name: "Capital One Auto", type: "auto" },
  // SoFi is a bank too: only its loans.
  { re: /\bSOFI\b(?!.*\b(BANK|TRANSFER|MONEY|SAVINGS|CHECKING|INVEST)\b)/, name: "SoFi", type: "personal" },
  { re: /\bUPSTART\b/, name: "Upstart", type: "personal" },
  { re: /LENDING ?CLUB/, name: "LendingClub", type: "personal" },
];

/** Card companies' names on a bank statement, when the row is a payment. */
const CARDS: readonly Lender[] = [
  { re: /CHASE (CREDIT CRD|CARD)/, name: "Chase", type: "card" },
  { re: /CAPITAL ONE/, name: "Capital One", type: "card" },
  { re: /AMERICAN EXPRESS|\bAMEX\b/, name: "American Express", type: "card" },
  { re: /\bDISCOVER\b/, name: "Discover", type: "card" },
  { re: /\bCITI ?(CARD|AUTOPAY|CTP)|CITIBANK.*(CARD|CRD)/, name: "Citi", type: "card" },
  { re: /BANK OF AMERICA.*(CARD|CRD)|BK OF AMER.*(CARD|CRD|VISA|MC)/, name: "Bank of America", type: "card" },
  { re: /WELLS FARGO.*(CARD|CRD|CCPYMT)|WF CREDIT CARD/, name: "Wells Fargo", type: "card" },
  { re: /APPLE ?CARD/, name: "Apple Card", type: "card" },
  { re: /BARCLAYCARD/, name: "Barclays", type: "card" },
  { re: /SYNCHRONY|\bSYNCB\b/, name: "Synchrony", type: "card" },
];
const CARD_PAYMENT = /AUTO ?-?PAY|E-?PAY|PA?YM[TN]|PMT|PAYMENT|DIRECTPAY/;

export interface LenderMatch {
  name: string;
  type: DebtType;
}

/** Whose loan or card this row pays, or null. */
export function lenderPayment(t: Pick<StatementTransaction, "description" | "amountCents" | "kind">): LenderMatch | null {
  if (t.amountCents <= 0 || t.kind === "pending" || t.kind === "refund") return null;
  const text = t.description.toUpperCase().replace(/\s+/g, " ");
  // A late fee or interest charge isn't the payment.
  if (/\b(FEE|INTEREST CHARGE)\b/.test(text)) return null;
  const hit =
    LOANS.find((l) => l.re.test(text)) ??
    (CARD_PAYMENT.test(text) ? CARDS.find((l) => l.re.test(text)) : undefined);
  return hit ? { name: hit.name, type: hit.type } : null;
}

export interface LoanPayments {
  lender: string;
  type: DebtType;
  /** Oldest first. */
  payments: { id: string; date: ISODate; amountCents: number }[];
  latestCents: number;
  /** The day of the month it's usually paid. */
  paymentDay: number;
}

/** The day seen most often; the latest one on a tie. */
function usualDay(dates: ISODate[]): number {
  const counts = new Map<number, number>();
  let best = Number(dates[0].slice(8));
  for (const d of dates) {
    const day = Number(d.slice(8));
    counts.set(day, (counts.get(day) ?? 0) + 1);
    if (counts.get(day)! >= counts.get(best)!) best = day;
  }
  return best;
}

/**
 * Every loan or card paid on these statements. Two loans with one lender
 * are told apart by amount when both are paid in the same month.
 */
export function findLoanPayments(transactions: StatementTransaction[]): LoanPayments[] {
  const groups = new Map<string, { match: LenderMatch; rows: StatementTransaction[] }>();
  for (const t of transactions) {
    const match = lenderPayment(t);
    if (!match) continue;
    const key = `${match.type}:${match.name}`;
    const g = groups.get(key) ?? { match, rows: [] };
    g.rows.push(t);
    groups.set(key, g);
  }
  return [...groups.values()].flatMap(({ match, rows }) => {
    const seen = new Map<string, number>();
    const several = rows.some((t) => {
      const month = t.date.slice(0, 7);
      const other = seen.get(month);
      seen.set(month, t.amountCents);
      return other !== undefined && other !== t.amountCents;
    });
    const sets =
      several && match.type !== "card"
        ? [...new Set(rows.map((t) => t.amountCents))].map((c) => rows.filter((t) => t.amountCents === c))
        : [rows];
    return sets.map((set): LoanPayments => {
      const sorted = [...set].sort((a, b) => (a.date < b.date ? -1 : 1));
      return {
        lender: match.name,
        type: match.type,
        payments: sorted.map(({ id, date, amountCents }) => ({ id, date, amountCents })),
        latestCents: sorted.at(-1)!.amountCents,
        paymentDay: usualDay(sorted.map((t) => t.date)),
      };
    });
  });
}

/** Whether the loan or card behind these payments is already on the Loans page. */
export function isKnownDebt(p: LoanPayments, debts: Debt[], all: LoanPayments[]): boolean {
  const key = merchantKey(p.lender);
  const theirs = debts.filter(
    (d) =>
      (d.type === "card") === (p.type === "card") &&
      [d.lender ?? "", d.name].some((n) => merchantKey(n).includes(key)),
  );
  if (theirs.length === 0) return false;
  const alone = all.filter((o) => o.lender === p.lender && o.type === p.type).length === 1;
  return alone || theirs.some((d) => Math.abs(debtSchedule(d).monthlyPaymentCents - p.latestCents) * 10 <= p.latestCents);
}

/**
 * What Add this loan starts with: the lender, the payment and the day. The
 * rate, the term and the start date aren't on a statement; once they're
 * typed, the amount borrowed is worked out from the payment.
 */
export function loanPrefill(p: LoanPayments, today: ISODate): DebtFormValues {
  const base = {
    ...defaultDebtValues(today, p.type),
    name: p.type === "card" ? (/card$/i.test(p.lender) ? p.lender : `${p.lender} card`) : p.lender,
    lender: p.lender,
    paymentDay: String(p.paymentDay),
  };
  return p.type === "card"
    ? { ...base, paymentKind: "fixed", payment: centsToDollarInput(p.latestCents) }
    : { ...base, statementPaymentCents: p.latestCents };
}
