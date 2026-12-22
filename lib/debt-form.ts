import { formDateError } from "./dates";
import { debtSchedule, isLoan, summarizeDebt } from "./debts";
import { formatCents, formatMonthYear } from "./format";
import { loanPayment, MAX_TERM_MONTHS } from "./loans";
import { centsToDollarInput, parseDollarsToCents } from "./plan-form";
import type { CardDebt, Debt, DebtType, ISODate, LoanDebt } from "./types";

/*
 * The Add and Edit form for a loan or card: values as typed, which fields
 * each type has, and validation into a Debt. Pure.
 */

export interface DebtFormValues {
  type: DebtType;
  name: string;
  lender: string;
  /** Dollars as typed: the original amount, or a card's balance today. */
  amount: string;
  /** Percent as typed. */
  apr: string;
  /** Months, as typed. */
  term: string;
  startDate: ISODate;
  /** 1–31, as typed. */
  paymentDay: string;
  /** Mortgages: dollars a month, optional. */
  escrow: string;
  pmi: string;
  /** Cards: a fixed payment or the minimum. */
  paymentKind: "fixed" | "minimum";
  payment: string;
  /**
   * From Import a statement: what the statement shows is paid each month.
   * The original amount is worked out from it (withStatementAmount).
   */
  statementPaymentCents?: number;
}

export type DebtFormField = Exclude<keyof DebtFormValues, "statementPaymentCents">;
export type DebtFormErrors = Partial<Record<DebtFormField, string>>;

/** The fields a type's form shows, in order. */
export function debtFields(values: Pick<DebtFormValues, "type" | "paymentKind">): DebtFormField[] {
  if (values.type === "card") {
    const fields: DebtFormField[] = ["name", "lender", "amount", "apr", "paymentKind"];
    if (values.paymentKind === "fixed") fields.push("payment");
    return [...fields, "paymentDay"];
  }
  const loan: DebtFormField[] = ["name", "lender", "amount", "apr", "term", "startDate", "paymentDay"];
  return values.type === "mortgage" ? [...loan, "escrow", "pmi"] : loan;
}

const USUAL_TERM: Record<DebtType, string> = {
  mortgage: "360",
  auto: "60",
  student: "120",
  personal: "36",
  card: "",
};

export const NAME_EXAMPLE: Record<DebtType, string> = {
  mortgage: "e.g. Condo",
  auto: "e.g. Honda Civic",
  student: "e.g. Federal loans",
  personal: "e.g. Moving costs",
  card: "e.g. Everyday card",
};

const MAX_NAME = 100;
/** $10,000,000.00: room for a mortgage. */
export const MAX_DEBT_CENTS = 1_000_000_000;

export function defaultDebtValues(today: ISODate, type: DebtType = "auto"): DebtFormValues {
  return {
    type,
    name: "",
    lender: "",
    amount: "",
    apr: "",
    term: USUAL_TERM[type],
    // Never guessed: a wrong one would give a wrong balance.
    startDate: "",
    paymentDay: String(Number(today.slice(8))),
    escrow: "",
    pmi: "",
    paymentKind: "fixed",
    payment: "",
  };
}

/** Switching type: the usual term comes with it, unless one was typed. */
export function withDebtType(values: DebtFormValues, type: DebtType): DebtFormValues {
  const untouched = values.term.trim() === "" || values.term === USUAL_TERM[values.type];
  return { ...values, type, term: untouched ? USUAL_TERM[type] : values.term };
}

export function debtToFormValues(debt: Debt, today: ISODate): DebtFormValues {
  const base = defaultDebtValues(today, debt.type);
  const shared = {
    ...base,
    name: debt.name,
    lender: debt.lender ?? "",
    apr: String(debt.aprPercent),
    startDate: debt.startDate,
    paymentDay: String(debt.paymentDay),
  };
  if (isLoan(debt)) {
    return {
      ...shared,
      amount: centsToDollarInput(debt.amountCents),
      term: String(debt.termMonths),
      escrow: debt.escrowCents ? centsToDollarInput(debt.escrowCents) : "",
      pmi: debt.pmiCents ? centsToDollarInput(debt.pmiCents) : "",
    };
  }
  return {
    ...shared,
    // The balance as it is today, by the estimate; typing the statement's
    // number starts the card again from there.
    amount: centsToDollarInput(summarizeDebt(debt, today).balanceCents),
    paymentKind: debt.payment.kind,
    payment: debt.payment.kind === "fixed" ? centsToDollarInput(debt.payment.cents) : "",
  };
}

const APR_RE = /^\d{1,3}(\.\d{1,3})?$/;

function parseApr(text: string): number | null {
  const t = text.trim().replace(/%$/, "").trim();
  if (!APR_RE.test(t)) return null;
  const n = Number(t);
  return n <= 100 ? n : null;
}

function parseCount(text: string, min: number, max: number): number | null {
  const t = text.trim();
  const n = Number(t);
  return /^\d+$/.test(t) && n >= min && n <= max ? n : null;
}

/** An optional amount: blank is none. */
function parseOptional(text: string): number | null {
  if (text.trim() === "") return 0;
  const cents = parseDollarsToCents(text);
  return cents !== null && cents <= MAX_DEBT_CENTS ? cents : null;
}

export type DebtFormResult = { ok: true; debt: Debt } | { ok: false; errors: DebtFormErrors };

/**
 * Checks the fields the type shows and builds the debt. Editing keeps the
 * saved extra payments. A card whose balance wasn't changed keeps the day
 * it was entered; a new balance counts from today.
 */
export function validateDebtForm(
  values: DebtFormValues,
  meta: { id: string; createdAt: string },
  today: ISODate,
  existing?: Debt,
): DebtFormResult {
  const errors: DebtFormErrors = {};
  const card = values.type === "card";

  const name = values.name.trim();
  if (!name) errors.name = "Enter a name you'll recognize.";
  else if (name.length > MAX_NAME) errors.name = `Keep the name under ${MAX_NAME} characters.`;
  const lender = values.lender.trim();
  if (lender.length > MAX_NAME) errors.lender = `Keep the lender under ${MAX_NAME} characters.`;

  const amountCents = parseDollarsToCents(values.amount);
  if (amountCents === null || amountCents <= 0) {
    errors.amount = card ? "Enter the balance, like 1240.50." : "Enter the amount borrowed, like 25000.";
  } else if (amountCents > MAX_DEBT_CENTS) errors.amount = "That amount looks too large.";

  const aprPercent = parseApr(values.apr);
  if (aprPercent === null) errors.apr = "Enter an APR from 0 to 100, like 6.5.";

  const paymentDay = parseCount(values.paymentDay, 1, 31);
  if (paymentDay === null) errors.paymentDay = "Enter a day from 1 to 31.";

  const base = {
    id: meta.id,
    name,
    ...(lender && { lender }),
    aprPercent: aprPercent ?? 0,
    paymentDay: paymentDay ?? 1,
    monthlyExtras: existing?.monthlyExtras ?? [],
    lumpSums: existing?.lumpSums ?? [],
    createdAt: meta.createdAt,
  };

  let debt: Debt;
  if (card) {
    const paymentCents = values.paymentKind === "fixed" ? parseDollarsToCents(values.payment) : null;
    if (values.paymentKind === "fixed" && (paymentCents === null || paymentCents <= 0)) {
      errors.payment = "Enter what you pay each month, like 90.";
    } else if (paymentCents !== null && paymentCents > MAX_DEBT_CENTS) {
      errors.payment = "That amount looks too large.";
    }
    const same =
      existing?.type === "card" && amountCents === summarizeDebt(existing, today).balanceCents;
    const next: CardDebt = {
      type: "card",
      ...base,
      amountCents: same ? existing.amountCents : (amountCents ?? 0),
      startDate: same ? existing.startDate : today,
      payment: paymentCents === null ? { kind: "minimum" } : { kind: "fixed", cents: paymentCents },
    };
    debt = next;
  } else {
    const termMonths = parseCount(values.term, 1, MAX_TERM_MONTHS);
    if (termMonths === null) errors.term = `Enter 1 to ${MAX_TERM_MONTHS} months.`;
    const dateError = formDateError(values.startDate, today, "Pick the day the loan started.");
    if (dateError) errors.startDate = dateError;
    const next: LoanDebt = {
      type: values.type as LoanDebt["type"],
      ...base,
      amountCents: amountCents ?? 0,
      termMonths: termMonths ?? 1,
      startDate: values.startDate,
    };
    if (values.type === "mortgage") {
      const escrow = parseOptional(values.escrow);
      const pmi = parseOptional(values.pmi);
      if (escrow === null) errors.escrow = "Enter an amount like 310, or leave it empty.";
      if (pmi === null) errors.pmi = "Enter an amount like 85, or leave it empty.";
      if (escrow) next.escrowCents = escrow;
      if (pmi) next.pmiCents = pmi;
    }
    debt = next;
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, debt };
}

/**
 * The line under the form once it's filled in: "$483.32 a month, paid off
 * January 2030." or that the payment never pays it off.
 */
export function debtPreview(debt: Debt): string {
  const s = debtSchedule(debt);
  const monthly = `${formatCents(s.monthlyPaymentCents)} ${debt.type === "card" && debt.payment.kind === "minimum" ? "to start" : "a month"}`;
  return s.payoffDate ? `${monthly}, paid off ${formatMonthYear(s.payoffDate)}.` : `${monthly}. ${s.note}.`;
}

/** What a loan with this payment, rate and term started at: loanPayment turned round. */
export function amountForPayment(paymentCents: number, aprPercent: number, termMonths: number): number {
  const r = aprPercent / 1200;
  const factor = r === 0 ? termMonths : -Math.expm1(-termMonths * Math.log1p(r)) / r;
  return Math.round(paymentCents * factor);
}

/**
 * For a loan found on a statement: the original amount, worked out from the
 * payment once the rate and term are typed. `touched` leaves alone an amount
 * the user typed. Escrow and PMI aren't part of the loan, so they come off
 * the payment first.
 */
export function withStatementAmount(values: DebtFormValues, touched: boolean): DebtFormValues {
  if (touched || !values.statementPaymentCents || values.type === "card") return values;
  const apr = parseApr(values.apr);
  const term = parseCount(values.term, 1, MAX_TERM_MONTHS);
  const extra = values.type === "mortgage" ? (parseOptional(values.escrow) ?? 0) + (parseOptional(values.pmi) ?? 0) : 0;
  const payment = values.statementPaymentCents - extra;
  if (apr === null || term === null || payment <= 0) return { ...values, amount: "" };
  const cents = amountForPayment(payment, apr, term);
  // To the dollar: it's an estimate, and loans are round numbers.
  const dollars = Math.round(cents / 100) * 100;
  return { ...values, amount: dollars > 0 && loanPayment(dollars, apr, term) > 0 ? centsToDollarInput(dollars) : "" };
}
