import { parseCsv } from "./csv";
import { isDateInRange } from "./dates";
import { bnplCharge, normalizeMerchant } from "./merchants";
import type { ISODate } from "./types";

/*
 * A bank or card statement exported as CSV, read into transactions. Pure:
 * the file's text in, transactions out; nothing is stored or sent.
 *
 * Every amount comes out the same way round, whatever the bank wrote:
 * positive is money out (a charge), negative is money in (a payment, a
 * refund). Chase and Bank of America print charges as negative numbers,
 * American Express, Discover and Apple Card as positive ones, and Capital
 * One and Citi in separate Debit and Credit columns; each preset says which.
 *
 * Only charges go on to detection (lib/watchdog.ts). Card payments
 * ("PAYMENT THANK YOU", "AUTOPAY"), transfers, refunds and credits, and
 * pending rows are counted in the summary and set aside.
 */

/** Files larger than this aren't read. */
export const MAX_STATEMENT_BYTES = 10 * 1024 * 1024;

export type RowKind = "charge" | "payment" | "transfer" | "refund" | "pending";

export interface StatementTransaction {
  /**
   * The same for the same row however often it's imported: a hash of the
   * date, amount, description and account, and which copy of that row it
   * is in its file (a real double charge is two rows, both kept).
   */
  id: string;
  date: ISODate;
  /** As the bank wrote it, trimmed. */
  description: string;
  /** Integer cents. Positive is money out, negative money in. */
  amountCents: number;
  kind: RowKind;
  /** "Netflix", "Blue Bottle Coffee". */
  merchant: string;
  /** For grouping one merchant's charges: "netflix". */
  merchantKey: string;
  /** Which account it came from: the preset, and the card's last digits if the file has them. */
  account: string;
}

export interface StatementSummary {
  rows: number;
  charges: number;
  payments: number;
  transfers: number;
  refunds: number;
  pending: number;
  /** Rows with no readable date or amount. */
  skipped: number;
}

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------

export type PresetId =
  | "chase-card"
  | "chase-checking"
  | "bofa-checking"
  | "bofa-card"
  | "capital-one"
  | "amex"
  | "amex-basic"
  | "discover"
  | "wells-fargo"
  | "citi"
  | "apple-card";

export interface StatementPreset {
  id: PresetId;
  /** The bank, as people say it: "Chase". */
  bank: string;
  /** Header names, lower case, that must all be in the header row. */
  headers: readonly string[];
  /** When set, the header row has exactly these columns and no others. */
  exact?: boolean;
  /** No header row; recognised from the shape of the first row. */
  headerless?: boolean;
  date: string;
  description: string;
  amount?: string;
  debit?: string;
  credit?: string;
  /** How the Amount column writes a charge. */
  chargesAre?: "negative" | "positive";
  /** A column that names the row's type ("Sale", "Payment", "Return"). */
  type?: string;
  /** A column that says "Pending". */
  status?: string;
  /** A column with a cleaner merchant name than the description. */
  merchant?: string;
  /** A column with the card or account number. */
  accountColumn?: string;
}

/**
 * Most specific first: Bank of America checking and the plain American
 * Express file both have Date, Description and Amount.
 */
export const PRESETS: readonly StatementPreset[] = [
  {
    id: "apple-card",
    bank: "Apple Card",
    headers: ["transaction date", "clearing date", "description", "merchant", "category", "type", "amount (usd)"],
    date: "transaction date",
    description: "description",
    amount: "amount (usd)",
    chargesAre: "positive",
    type: "type",
    merchant: "merchant",
  },
  {
    id: "capital-one",
    bank: "Capital One",
    headers: ["transaction date", "posted date", "card no.", "description", "category", "debit", "credit"],
    date: "transaction date",
    description: "description",
    debit: "debit",
    credit: "credit",
    accountColumn: "card no.",
  },
  {
    id: "chase-card",
    bank: "Chase",
    headers: ["transaction date", "post date", "description", "category", "type", "amount"],
    date: "transaction date",
    description: "description",
    amount: "amount",
    chargesAre: "negative",
    type: "type",
  },
  {
    id: "chase-checking",
    bank: "Chase",
    headers: ["details", "posting date", "description", "amount", "type", "balance"],
    date: "posting date",
    description: "description",
    amount: "amount",
    chargesAre: "negative",
    type: "type",
  },
  {
    id: "discover",
    bank: "Discover",
    headers: ["trans. date", "post date", "description", "amount", "category"],
    date: "trans. date",
    description: "description",
    amount: "amount",
    chargesAre: "positive",
  },
  {
    id: "citi",
    bank: "Citi",
    headers: ["status", "date", "description", "debit", "credit"],
    date: "date",
    description: "description",
    debit: "debit",
    credit: "credit",
    status: "status",
  },
  {
    id: "bofa-card",
    bank: "Bank of America",
    headers: ["posted date", "reference number", "payee", "address", "amount"],
    date: "posted date",
    description: "payee",
    amount: "amount",
    chargesAre: "negative",
  },
  {
    id: "bofa-checking",
    bank: "Bank of America",
    headers: ["date", "description", "amount", "running bal."],
    date: "date",
    description: "description",
    amount: "amount",
    chargesAre: "negative",
  },
  {
    id: "amex",
    bank: "American Express",
    headers: ["date", "description", "amount", "card member", "account #"],
    date: "date",
    description: "description",
    amount: "amount",
    chargesAre: "positive",
    accountColumn: "account #",
  },
  {
    id: "amex-basic",
    bank: "American Express",
    headers: ["date", "description", "amount"],
    exact: true,
    date: "date",
    description: "description",
    amount: "amount",
    chargesAre: "positive",
  },
  {
    // Wells Fargo's download has no header: date, amount, "*", check
    // number, description. Charges are negative.
    id: "wells-fargo",
    bank: "Wells Fargo",
    headers: [],
    headerless: true,
    date: "0",
    description: "4",
    amount: "1",
    chargesAre: "negative",
  },
];

export function presetById(id: PresetId): StatementPreset {
  return PRESETS.find((p) => p.id === id)!;
}

/** "Amount (USD)" is "amount (usd)": trimmed, lower case, spaces collapsed. */
export function normalizeHeader(h: string): string {
  return h.replace(/^﻿/, "").trim().replace(/\s+/g, " ").toLowerCase();
}

// ---------------------------------------------------------------------------
// Dates and amounts
// ---------------------------------------------------------------------------

/**
 * "12/03/2026", "12/3/26", "2026-12-03" (and "12-03-2026") as YYYY-MM-DD,
 * or null. Two-digit years are 2000 and later. A time after the date is
 * ignored.
 */
export function parseStatementDate(raw: string): ISODate | null {
  const s = raw.trim().split(/[ T]/)[0];
  let y: number, m: number, d: number;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (match) {
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(s))) {
    [m, d, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (match[3].length === 2) y += 2000;
  } else {
    return null;
  }
  const iso = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return isDateInRange(iso) ? iso : null;
}

/**
 * An amount as integer cents, or null: "-12.34", "$1,234.56", "(12.34)" and
 * "12.34-" (both negative), "+5", ".99". Never through a float.
 */
export function parseAmount(raw: string): number | null {
  let s = raw.trim().replace(/[$,\s]/g, "").replace(/^USD/i, "");
  if (s === "") return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.endsWith("-")) {
    negative = !negative;
    s = s.slice(0, -1);
  }
  if (/^CR$/i.test(s.slice(-2))) {
    negative = !negative;
    s = s.slice(0, -2);
  }
  const match = /^([+-])?(\d*)(?:\.(\d{0,2}))?$/.exec(s);
  if (!match || (match[2] === "" && (match[3] ?? "") === "")) return null;
  if (match[1] === "-") negative = !negative;
  const cents = Number(match[2] || "0") * 100 + Number((match[3] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents || 0 : cents;
}

// ---------------------------------------------------------------------------
// Detecting the bank
// ---------------------------------------------------------------------------

export interface DetectedLayout {
  preset: StatementPreset;
  /** Index of the header row in the parsed rows; -1 when there is none. */
  headerRow: number;
  /** Column index by header name. */
  columns: Map<string, number>;
}

const HEADER_SEARCH_ROWS = 20;

function columnMap(header: string[]): Map<string, number> {
  const map = new Map<string, number>();
  header.forEach((h, i) => {
    const key = normalizeHeader(h);
    if (!map.has(key)) map.set(key, i);
  });
  return map;
}

function looksLikeWellsFargo(row: string[] | undefined): boolean {
  return (
    !!row &&
    row.length >= 5 &&
    parseStatementDate(row[0]) !== null &&
    parseAmount(row[1]) !== null &&
    row[2].trim() === "*"
  );
}

/**
 * Which preset a file matches, looking for a header row in its first 20
 * rows (Bank of America puts a balance summary above its header).
 */
export function detectLayout(rows: string[][]): DetectedLayout | null {
  if (looksLikeWellsFargo(rows[0])) {
    const wf = presetById("wells-fargo");
    return { preset: wf, headerRow: -1, columns: new Map() };
  }
  for (let r = 0; r < Math.min(rows.length, HEADER_SEARCH_ROWS); r++) {
    const columns = columnMap(rows[r]);
    const names = new Set(columns.keys());
    names.delete("");
    for (const preset of PRESETS) {
      if (preset.headerless) continue;
      if (!preset.headers.every((h) => names.has(h))) continue;
      if (preset.exact && names.size !== preset.headers.length) continue;
      if (preset.id === "amex-basic" && !chargesLookPositive(rows.slice(r + 1), columns.get("amount")!)) {
        // A three-column file whose amounts are mostly negative is another
        // bank's, with charges as negatives: ask rather than guess.
        continue;
      }
      return { preset, headerRow: r, columns };
    }
  }
  return null;
}

/** Most amounts are positive: charges written as positive numbers. */
function chargesLookPositive(rows: string[][], col: number): boolean {
  let pos = 0;
  let neg = 0;
  for (const row of rows.slice(0, 200)) {
    const c = parseAmount(row[col] ?? "");
    if (c === null || c === 0) continue;
    if (c > 0) pos++;
    else neg++;
  }
  return pos >= neg;
}

// ---------------------------------------------------------------------------
// Mapping columns by hand
// ---------------------------------------------------------------------------

/** How to read a file no preset knows, chosen on the column-mapping step. */
export interface ColumnMapping {
  /** Index of the header row; -1 when the file has none. */
  headerRow: number;
  date: number;
  description: number;
  /** One signed Amount column... */
  amount?: number;
  /** ...or a Debit column and a Credit column. */
  debit?: number;
  credit?: number;
  /** For an Amount column: how a charge is written. */
  chargesAre: "negative" | "positive";
}

export const PREVIEW_ROWS = 5;

/** What the column-mapping step shows: the headers and the first 5 rows. */
export interface MappingPreview {
  headerRow: number;
  headers: string[];
  rows: string[][];
  /** A first guess at each column, from the header names and the values. */
  guess: ColumnMapping;
}

export function mappingPreview(rows: string[][]): MappingPreview {
  // The header is the first row with no date in it, if it comes before the
  // first row that has one.
  const firstDated = rows.findIndex((r) => r.some((f) => parseStatementDate(f) !== null));
  const headerRow = firstDated > 0 ? firstDated - 1 : -1;
  const width = Math.max(0, ...rows.slice(0, 50).map((r) => r.length));
  const headers =
    headerRow >= 0
      ? Array.from({ length: width }, (_, i) => rows[headerRow][i]?.trim() || `Column ${i + 1}`)
      : Array.from({ length: width }, (_, i) => `Column ${i + 1}`);
  const body = rows.slice(headerRow + 1);
  const preview = body.slice(0, PREVIEW_ROWS);
  return { headerRow, headers, rows: preview, guess: guessMapping(headerRow, headers, body.slice(0, 50)) };
}

function guessMapping(headerRow: number, headers: string[], body: string[][]): ColumnMapping {
  const names = headers.map(normalizeHeader);
  const find = (re: RegExp, except: number[] = []) =>
    names.findIndex((n, i) => re.test(n) && !except.includes(i));
  const share = (i: number, test: (v: string) => boolean) =>
    body.length ? body.filter((r) => test(r[i] ?? "")).length / body.length : 0;
  const cols = headers.map((_, i) => i);

  let date = find(/date/);
  if (date === -1) date = cols.find((i) => share(i, (v) => parseStatementDate(v) !== null) > 0.8) ?? 0;
  const debit = find(/debit|withdrawal|money out|charges?$/);
  const credit = find(/credit|deposit|money in|payments?$/, [debit]);
  let amount = find(/amount|amt/);
  if (amount === -1 && (debit === -1 || credit === -1)) {
    amount = cols.find((i) => i !== date && share(i, (v) => parseAmount(v) !== null) > 0.8) ?? -1;
  }
  let description = find(/desc|payee|merchant|name|memo|details|narrative/, [date, amount, debit, credit]);
  if (description === -1) {
    // The column with the longest text.
    let best = -1;
    let bestLen = -1;
    for (const i of cols) {
      if ([date, amount, debit, credit].includes(i)) continue;
      const len = body.reduce((s, r) => s + (r[i]?.length ?? 0), 0);
      if (len > bestLen) [best, bestLen] = [i, len];
    }
    description = best === -1 ? 0 : best;
  }

  const useSplit = amount === -1 && debit !== -1 && credit !== -1;
  let chargesAre: "negative" | "positive" = "negative";
  if (!useSplit && amount !== -1) {
    const values = body.map((r) => parseAmount(r[amount] ?? "")).filter((c): c is number => c !== null && c !== 0);
    // Statements are mostly charges: whichever sign most rows have.
    chargesAre = values.filter((c) => c > 0).length > values.length / 2 ? "positive" : "negative";
  }
  return {
    headerRow,
    date,
    description,
    ...(useSplit ? { debit, credit } : { amount: amount === -1 ? 0 : amount }),
    chargesAre,
  };
}

/** Why a mapping can't be used, or null. */
export function mappingError(m: ColumnMapping): string | null {
  const split = m.debit !== undefined || m.credit !== undefined;
  if (split && (m.debit === undefined || m.credit === undefined)) return "Choose both a Debit and a Credit column.";
  if (!split && m.amount === undefined) return "Choose the Amount column.";
  const used = [m.date, m.description, ...(split ? [m.debit!, m.credit!] : [m.amount!])];
  if (new Set(used).size !== used.length) return "Choose a different column for each.";
  return null;
}

// ---------------------------------------------------------------------------
// Rows to transactions
// ---------------------------------------------------------------------------

const CARD_PAYMENT_RE =
  /PAYMENT,? THANK ?YOU|THANK YOU FOR (YOUR )?PAYMENT|AUTO-?PAY|AUTOMATIC PAYMENT|ONLINE PAYMENT|MOBILE PAYMENT|PAYMENT RECEIVED|E-?PAYMENT|CREDIT CA?RD PA?YM|CRD PAYMT|CARD PAYMENT|DIRECTPAY|INTERNET PAYMENT|PAYMENT - THANK|\bPYMT\b|\bPMT\b.*\bTHANK/;
const TRANSFER_RE =
  /\bTRANSFER\b|\bXFER\b|\bZELLE\b|\bWIRE (TRANSFER|IN|OUT)\b|\bTRANSFER (TO|FROM)\b|\bDEPOSIT\b|\bDIRECT DEP|\bPAYROLL\b|\bATM (WITHDRAWAL|CASH|W\/D)\b/;
const PAYMENT_TYPE_RE = /^(payment|autopay|bill payment)$/i;
const TRANSFER_TYPE_RE = /XFER|TRANSFER/i;
const REFUND_TYPE_RE = /^(return|refund|credit)$/i;
const PENDING_RE = /pending/i;

/**
 * What a row is. `amountCents` is already money-out-positive.
 * Order matters: a pending row is pending whatever else it is, and a Buy
 * Now, Pay Later installment ("AFFIRM ONLINE PAYMENT") is a charge, not a
 * card payment.
 */
export function classifyRow(
  description: string,
  amountCents: number,
  { type, status }: { type?: string; status?: string } = {},
): RowKind {
  const upper = description.toUpperCase();
  if ((status && PENDING_RE.test(status)) || /^PENDING\b/.test(upper)) return "pending";
  if (amountCents >= 0 && bnplCharge(description)) return "charge";
  if ((type && PAYMENT_TYPE_RE.test(type.trim())) || CARD_PAYMENT_RE.test(upper)) return "payment";
  if (TRANSFER_RE.test(upper) || (type && TRANSFER_TYPE_RE.test(type))) return "transfer";
  if (amountCents < 0 || (type && REFUND_TYPE_RE.test(type.trim()))) return "refund";
  return "charge";
}

/** A fast 53-bit string hash (cyrb53), as 14 hex digits. */
function hash53(s: string, seed: number): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}

/**
 * A transaction's id: two hashes of its date, amount, description and
 * account (106 bits), and which copy of that exact row it is in its file.
 */
export function transactionId(
  date: ISODate,
  amountCents: number,
  description: string,
  account: string,
  copy = 0,
): string {
  const s = `${date}|${amountCents}|${description}|${account}|${copy}`;
  return `t${hash53(s, 1)}${hash53(s, 2)}`;
}

interface RawRow {
  date: string;
  description: string;
  merchantText?: string;
  amountCents: number | null;
  type?: string;
  status?: string;
  account: string;
}

function rowsToTransactions(raw: RawRow[]): { transactions: StatementTransaction[]; summary: StatementSummary } {
  const summary: StatementSummary = { rows: raw.length, charges: 0, payments: 0, transfers: 0, refunds: 0, pending: 0, skipped: 0 };
  const copies = new Map<string, number>();
  const transactions: StatementTransaction[] = [];
  for (const r of raw) {
    const date = parseStatementDate(r.date);
    const description = r.description.trim().replace(/\s+/g, " ");
    if (!date || r.amountCents === null || !description) {
      summary.skipped++;
      continue;
    }
    const kind = classifyRow(description, r.amountCents, { type: r.type, status: r.status });
    const base = `${date}|${r.amountCents}|${description}|${r.account}`;
    const copy = copies.get(base) ?? 0;
    copies.set(base, copy + 1);
    const merchant = normalizeMerchant(r.merchantText?.trim() || description);
    transactions.push({
      id: transactionId(date, r.amountCents, description, r.account, copy),
      date,
      description,
      amountCents: r.amountCents,
      kind,
      merchant: merchant.name,
      merchantKey: merchant.key,
      account: r.account,
    });
    if (kind === "charge") summary.charges++;
    else if (kind === "payment") summary.payments++;
    else if (kind === "transfer") summary.transfers++;
    else if (kind === "refund") summary.refunds++;
    else summary.pending++;
  }
  return { transactions, summary };
}

/** Debit and Credit columns as one signed amount: a debit is money out. */
function splitAmount(debit: string | undefined, credit: string | undefined): number | null {
  const d = debit?.trim() ? parseAmount(debit) : null;
  const c = credit?.trim() ? parseAmount(credit) : null;
  if (d === null && c === null) return null;
  // Citi writes credits as negatives; either way a credit is money in.
  return Math.abs(d ?? 0) - Math.abs(c ?? 0);
}

function lastDigits(v: string | undefined): string {
  const digits = (v ?? "").replace(/\D/g, "");
  return digits ? `-${digits.slice(-4)}` : "";
}

function presetRows(rows: string[][], layout: DetectedLayout): RawRow[] {
  const { preset, headerRow, columns } = layout;
  const col = (name: string | undefined) => (name === undefined ? -1 : preset.headerless ? Number(name) : (columns.get(name) ?? -1));
  const iDate = col(preset.date);
  const iDesc = col(preset.description);
  const iAmount = col(preset.amount);
  const iDebit = col(preset.debit);
  const iCredit = col(preset.credit);
  const iType = col(preset.type);
  const iStatus = col(preset.status);
  const iMerchant = col(preset.merchant);
  const iAccount = col(preset.accountColumn);
  const sign = preset.chargesAre === "negative" ? -1 : 1;
  return rows.slice(headerRow + 1).map((row) => {
    let amountCents: number | null;
    if (iAmount !== -1) {
      const a = parseAmount(row[iAmount] ?? "");
      amountCents = a === null ? null : sign * a || 0;
    } else {
      amountCents = splitAmount(row[iDebit], row[iCredit]);
    }
    return {
      date: row[iDate] ?? "",
      description: row[iDesc] ?? "",
      merchantText: iMerchant === -1 ? undefined : row[iMerchant],
      amountCents,
      type: iType === -1 ? undefined : row[iType],
      status: iStatus === -1 ? undefined : row[iStatus],
      account: preset.id + (iAccount === -1 ? "" : lastDigits(row[iAccount])),
    };
  });
}

function mappedRows(rows: string[][], m: ColumnMapping): RawRow[] {
  const sign = m.chargesAre === "negative" ? -1 : 1;
  return rows.slice(m.headerRow + 1).map((row) => {
    let amountCents: number | null;
    if (m.amount !== undefined) {
      const a = parseAmount(row[m.amount] ?? "");
      amountCents = a === null ? null : sign * a || 0;
    } else {
      amountCents = splitAmount(row[m.debit!], row[m.credit!]);
    }
    return { date: row[m.date] ?? "", description: row[m.description] ?? "", amountCents, account: "custom" };
  });
}

// ---------------------------------------------------------------------------
// The whole file
// ---------------------------------------------------------------------------

export type StatementResult =
  | {
      status: "ok";
      /** The preset's bank, or null for a file mapped by hand. */
      bank: string | null;
      preset: PresetId | "custom";
      transactions: StatementTransaction[];
      summary: StatementSummary;
    }
  | { status: "needs-mapping"; preview: MappingPreview }
  | { status: "error"; error: string };

/**
 * Reads a statement. With no mapping, a file no preset recognises comes
 * back as "needs-mapping" with a preview for the column-mapping step; call
 * again with the chosen mapping.
 */
export function readStatement(text: string, mapping?: ColumnMapping): StatementResult {
  if (text.length > MAX_STATEMENT_BYTES) {
    return { status: "error", error: "That file is over 10 MB. Export a shorter date range and try again." };
  }
  let rows: string[][];
  try {
    rows = parseCsv(text);
  } catch {
    return { status: "error", error: "That file couldn't be read as CSV." };
  }
  if (rows.length === 0) return { status: "error", error: "That file is empty." };

  if (mapping) {
    const problem = mappingError(mapping);
    if (problem) return { status: "error", error: problem };
    const { transactions, summary } = rowsToTransactions(mappedRows(rows, mapping));
    if (transactions.length === 0) return { status: "error", error: "No rows had a date and an amount in the columns chosen." };
    return { status: "ok", bank: null, preset: "custom", transactions, summary };
  }

  const layout = detectLayout(rows);
  if (!layout) {
    if (rows.every((r) => r.length < 2)) {
      return { status: "error", error: "That file doesn't look like a statement: it has only one column." };
    }
    return { status: "needs-mapping", preview: mappingPreview(rows) };
  }
  const { transactions, summary } = rowsToTransactions(presetRows(rows, layout));
  if (transactions.length === 0) {
    return { status: "error", error: "That file has a header but no transactions." };
  }
  return { status: "ok", bank: layout.preset.bank, preset: layout.preset.id, transactions, summary };
}

/** Adds up summaries from several files. */
export function addSummaries(a: StatementSummary, b: StatementSummary): StatementSummary {
  return {
    rows: a.rows + b.rows,
    charges: a.charges + b.charges,
    payments: a.payments + b.payments,
    transfers: a.transfers + b.transfers,
    refunds: a.refunds + b.refunds,
    pending: a.pending + b.pending,
    skipped: a.skipped + b.skipped,
  };
}

export const EMPTY_SUMMARY: StatementSummary = {
  rows: 0,
  charges: 0,
  payments: 0,
  transfers: 0,
  refunds: 0,
  pending: 0,
  skipped: 0,
};

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * "412 charges read. Set aside: 3 card payments, 2 transfers, 5 refunds
 * and credits, 1 pending." Only the kinds the file has are named.
 */
export function summaryText(s: StatementSummary): string {
  const aside = [
    s.payments && plural(s.payments, "card payment", "card payments"),
    s.transfers && plural(s.transfers, "transfer", "transfers"),
    s.refunds && plural(s.refunds, "refund or credit", "refunds and credits"),
    s.pending && `${s.pending} pending`,
  ].filter(Boolean) as string[];
  const parts = [`${plural(s.charges, "charge", "charges")} read.`];
  if (aside.length) {
    parts.push(
      `Set aside: ${aside.length === 1 ? aside[0] : `${aside.slice(0, -1).join(", ")} and ${aside.at(-1)}`}.`,
    );
  }
  if (s.skipped) parts.push(`${plural(s.skipped, "row", "rows")} had no date or amount and ${s.skipped === 1 ? "was" : "were"} skipped.`);
  return parts.join(" ");
}
