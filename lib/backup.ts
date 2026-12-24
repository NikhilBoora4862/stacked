import { keepsBills, keepsDebts, keepsDismissals, keepsSubscriptions, keepsTransactions } from "./backup-keep";
import { BILL_CATEGORIES } from "./bills";
import { isDateInRange, isISODate } from "./dates";
import { DEBT_TYPES, debtSchedule } from "./debts";
import { formatDueDate } from "./format";
import { PAY_FREQUENCIES } from "./pay-schedule-form";
import { PLAN_TYPES, PROVIDERS } from "./plan-form";
import { generatePayments } from "./schedule";
import { normalizeSubscription } from "./stored-subscription";
import {
  BILLING_CYCLES,
  SUBSCRIPTION_CATEGORIES,
  SUBSCRIPTION_STATUSES,
  sortedHistory,
} from "./subscriptions";
import type {
  Bill,
  BillCategory,
  BillingCycle,
  CardDebt,
  Debt,
  LoanType,
  ExtraAllocation,
  ExtraPayment,
  PaymentStatusOverride,
  PaySchedule,
  Plan,
  PlanType,
  Provider,
  PayFrequency,
  Subscription,
  SubscriptionCategory,
  StoredSubscription,
  StoredSubscriptionStatus,
  StoredTransaction,
  WatchdogDismissal,
} from "./types";

/*
 * Export/import of everything stored on this device. Pure: building the file
 * and validating an imported one. Reading/writing the database is in repo.ts.
 */

export const BACKUP_APP = "stacked";
export const BACKUP_VERSION = 1;
/** Room for statements imported over a few years, not only plans. */
export const MAX_BACKUP_BYTES = 40 * 1024 * 1024;
const MAX_PLANS = 1000;
const MAX_TRANSACTIONS = 100_000;
const MAX_DISMISSALS = 10_000;
const MAX_SUBSCRIPTIONS = 1000;
const MAX_DEBTS = 500;
const MAX_BILLS = 1000;
const MAX_PRICE_POINTS = 500;
const MAX_TEXT = 500;

export interface BackupData {
  plans: Plan[];
  paymentStatuses: PaymentStatusOverride[];
  /** Absent in files made before extra payments existed. */
  extraPayments?: ExtraPayment[];
  paySchedule: PaySchedule | null;
  /** Absent in files made before subscriptions existed. */
  subscriptions?: Subscription[];
  /** Imported statement rows. Absent in files made before Import a statement. */
  transactions?: StoredTransaction[];
  /** Findings marked "This is normal". Absent in files made before Import a statement. */
  watchdogDismissals?: WatchdogDismissal[];
  /** Loans and cards. Absent in files made before Loans. */
  debts?: Debt[];
  /** Absent in files made before Loans. */
  bills?: Bill[];
}

export interface BackupFile extends BackupData {
  app: typeof BACKUP_APP;
  version: typeof BACKUP_VERSION;
  /** ISO timestamp. */
  exportedAt: string;
}

export interface BackupSummary {
  planCount: number;
  subscriptionCount: number;
  transactionCount: number;
  hasPaySchedule: boolean;
  /** YYYY-MM-DD the file was made, if the file says. */
  exportedOn: string | null;
}

export type ParseBackupResult =
  | { ok: true; data: BackupData; summary: BackupSummary }
  | { ok: false; error: string };

/** The payments and extra payments that belong to one of these plans. */
export function withoutStrays(
  plans: Plan[],
  statuses: PaymentStatusOverride[],
  extras: ExtraPayment[],
): { paymentStatuses: PaymentStatusOverride[]; extraPayments: ExtraPayment[] } {
  const counts = new Map(plans.map((p) => [p.id, p.installmentCount]));
  const exists = (planId: string, index: number) => index < (counts.get(planId) ?? 0);
  return {
    paymentStatuses: statuses.filter((s) => exists(s.planId, s.index)),
    extraPayments: extras.filter(
      (e) => counts.has(e.planId) && e.allocations.every((a) => exists(e.planId, a.index)),
    ),
  };
}

export function buildBackupFile(
  data: BackupData,
  exportedAt: string,
): BackupFile {
  // A payment without its plan would get the whole file refused later.
  const kept = withoutStrays(data.plans, data.paymentStatuses, data.extraPayments ?? []);
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt,
    ...data,
    paymentStatuses: kept.paymentStatuses,
    ...(data.extraPayments && { extraPayments: kept.extraPayments }),
  };
}

export function serializeBackup(file: BackupFile): string {
  return JSON.stringify(file, null, 2);
}

export function backupFileName(today: string): string {
  return `stacked-backup-${today}.json`;
}

/**
 * A short description of what's stored, for the import confirmation:
 * "3 plans, 2 subscriptions and a pay schedule". Subscriptions are only
 * named when there are some.
 */
export function summarize(data: BackupData): string {
  const n = data.plans.length;
  const parts = [`${n} ${n === 1 ? "plan" : "plans"}`];
  const s = data.subscriptions?.length ?? 0;
  if (s > 0) parts.push(`${s} ${s === 1 ? "subscription" : "subscriptions"}`);
  const d = data.debts?.length ?? 0;
  if (d > 0) parts.push(`${d} ${d === 1 ? "debt" : "debts"}`);
  const b = data.bills?.length ?? 0;
  if (b > 0) parts.push(`${b} ${b === 1 ? "bill" : "bills"}`);
  const t = data.transactions?.length ?? 0;
  if (t > 0) parts.push(`${t.toLocaleString("en-US")} imported ${t === 1 ? "transaction" : "transactions"}`);
  if (data.paySchedule) parts.push("a pay schedule");
  return parts.length === 1
    ? parts[0]
    : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

export { keepsBills, keepsDebts, keepsDismissals, keepsSubscriptions, keepsTransactions };

export const KEEPS_SUBSCRIPTIONS_NOTE =
  "This backup doesn't include subscriptions. Yours will stay as they are.";

export const KEEPS_LOANS_NOTE =
  "This backup doesn't include loans or bills. Yours will stay as they are.";

/** The part of `current` an import of `incoming` replaces. */
export function replacedByImport(
  current: BackupData,
  incoming: BackupData,
): BackupData {
  return {
    ...current,
    subscriptions: keepsSubscriptions(incoming) ? undefined : current.subscriptions,
    transactions: keepsTransactions(incoming) ? undefined : current.transactions,
    watchdogDismissals: keepsDismissals(incoming) ? undefined : current.watchdogDismissals,
    debts: keepsDebts(incoming) ? undefined : current.debts,
    bills: keepsBills(incoming) ? undefined : current.bills,
  };
}

function hasAnything(data: BackupData): boolean {
  return (
    data.plans.length > 0 ||
    (data.subscriptions?.length ?? 0) > 0 ||
    (data.transactions?.length ?? 0) > 0 ||
    (data.debts?.length ?? 0) > 0 ||
    (data.bills?.length ?? 0) > 0 ||
    data.paySchedule !== null
  );
}

/**
 * The import confirmation: what gets replaced with what, and, only for a
 * backup with no subscriptions section, or none for the loans and bills
 * stored here, the note that they stay.
 */
export function importConfirmation(
  current: BackupData,
  incoming: BackupData,
  exportedOn: string | null,
  today: string,
): { text: string; note: string | null } {
  const replaced = replacedByImport(current, incoming);
  const from = exportedOn
    ? `a backup made ${formatDueDate(exportedOn, today)}`
    : "this backup";
  const keepsLoans =
    (keepsDebts(incoming) && (current.debts?.length ?? 0) > 0) ||
    (keepsBills(incoming) && (current.bills?.length ?? 0) > 0);
  const notes = [
    keepsSubscriptions(incoming) ? KEEPS_SUBSCRIPTIONS_NOTE : null,
    keepsLoans ? KEEPS_LOANS_NOTE : null,
  ].filter((n) => n !== null);
  return {
    text: `${
      hasAnything(replaced)
        ? `Your ${summarize(replaced)} will be replaced with`
        : "This will load"
    } ${summarize(incoming)} from ${from}. You can undo it for a few seconds afterwards; export first if you want to keep a copy.`,
    note: notes.length > 0 ? notes.join(" ") : null,
  };
}

/** What a payment's record is checked against: its plan, and how many payments that has. */
export type PlanSizes = Map<string, Pick<Plan, "id" | "installmentCount">>;

/*
 * Each record's own checks. A backup is refused if one fails; a synced
 * record is left out (lib/sync-records.ts).
 */

class BackupError extends Error {}

function fail(message: string): never {
  throw new BackupError(message);
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const PROVIDER_VALUES = new Set<string>(PROVIDERS.map((p) => p.value));
const PLAN_TYPE_VALUES = new Set<string>(PLAN_TYPES.map((t) => t.value));
const FREQUENCY_VALUES = new Set<string>(PAY_FREQUENCIES.map((f) => f.value));
const CYCLE_VALUES = new Set<string>(BILLING_CYCLES.map((c) => c.value));
// "trial" is how files made before the Free trial switch mark a trial.
const STATUS_VALUES = new Set<string>([
  ...SUBSCRIPTION_STATUSES.map((c) => c.value),
  "trial",
]);
const CATEGORY_VALUES = new Set<string>(SUBSCRIPTION_CATEGORIES.map((c) => c.value));

function text(
  v: unknown,
  field: string,
  where: string,
  max = MAX_TEXT,
): string {
  if (typeof v !== "string" || v.trim() === "" || v.length > max) {
    fail(`${where} has a missing or invalid ${field}.`);
  }
  return v;
}

function positiveInt(v: unknown, field: string, where: string): number {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v <= 0) {
    fail(`${where} has an invalid ${field}.`);
  }
  return v;
}

/** A YYYY-MM-DD date from 2000 through 2099; later ones can't be shown. */
function isoDate(v: unknown, field: string, where: string): string {
  if (typeof v !== "string" || !isDateInRange(v)) {
    fail(`${where} has an invalid ${field}.`);
  }
  return v;
}

export function parsePlan(v: unknown, i: number): Plan {
  const where = `Plan ${i + 1}`;
  if (!isObject(v)) fail(`${where} isn't a valid plan.`);
  const provider = v.provider;
  if (typeof provider !== "string" || !PROVIDER_VALUES.has(provider)) {
    fail(`${where} has an unknown provider.`);
  }
  const planType = v.planType;
  if (typeof planType !== "string" || !PLAN_TYPE_VALUES.has(planType)) {
    fail(`${where} has an unknown plan type.`);
  }
  if (typeof v.firstPaymentAtPurchase !== "boolean") {
    fail(`${where} has an invalid firstPaymentAtPurchase.`);
  }

  // Rebuild field by field so unknown properties are dropped.
  const plan: Plan = {
    id: text(v.id, "id", where, 100),
    provider: provider as Provider,
    merchant: text(v.merchant, "store name", where, 100),
    purchaseCents: positiveInt(v.purchaseCents, "purchase amount", where),
    planType: planType as PlanType,
    startDate: isoDate(v.startDate, "start date", where),
    installmentCount: positiveInt(
      v.installmentCount,
      "installment count",
      where,
    ),
    firstPaymentAtPurchase: v.firstPaymentAtPurchase,
    createdAt: text(v.createdAt, "createdAt", where, 100),
  };
  if (v.aprPercent !== undefined) {
    if (
      typeof v.aprPercent !== "number" ||
      !Number.isFinite(v.aprPercent) ||
      v.aprPercent < 0 ||
      v.aprPercent > 100
    ) {
      fail(`${where} has an invalid APR.`);
    }
    plan.aprPercent = v.aprPercent;
  }
  if (v.notes !== undefined) {
    if (typeof v.notes !== "string" || v.notes.length > MAX_TEXT) {
      fail(`${where} has invalid notes.`);
    }
    if (v.notes) plan.notes = v.notes;
  }

  // The schedule engine's own checks (e.g. pay in 4 has 4 installments).
  try {
    generatePayments(plan);
  } catch {
    fail(`${where} (${plan.merchant}) can't produce a payment schedule.`);
  }
  return plan;
}

export function parseStatus(
  v: unknown,
  i: number,
  plansById: PlanSizes,
): PaymentStatusOverride {
  const where = `Payment status ${i + 1}`;
  if (!isObject(v)) fail(`${where} isn't valid.`);
  const plan =
    typeof v.planId === "string" ? plansById.get(v.planId) : undefined;
  if (!plan) fail(`${where} refers to a plan that isn't in the file.`);
  const index = v.index;
  if (
    typeof index !== "number" ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= plan.installmentCount
  ) {
    fail(`${where} refers to a payment that doesn't exist.`);
  }
  if (v.status !== "paid" && v.status !== "missed") {
    fail(`${where} has an unknown status.`);
  }
  const status: PaymentStatusOverride = {
    planId: plan.id,
    index,
    status: v.status,
  };
  if (v.paidAt !== undefined) {
    status.paidAt = isoDate(v.paidAt, "paid date", where);
  }
  return status;
}

export function parseExtra(
  v: unknown,
  i: number,
  plansById: PlanSizes,
): ExtraPayment {
  const where = `Extra payment ${i + 1}`;
  if (!isObject(v) || v.kind !== "extra") fail(`${where} isn't valid.`);
  const plan =
    typeof v.planId === "string" ? plansById.get(v.planId) : undefined;
  if (!plan) fail(`${where} refers to a plan that isn't in the file.`);
  const amountCents = positiveInt(v.amountCents, "amount", where);
  if (!Array.isArray(v.allocations) || v.allocations.length === 0) {
    fail(`${where} has no allocations.`);
  }
  const allocations: ExtraAllocation[] = v.allocations.map((a) => {
    if (
      !isObject(a) ||
      typeof a.index !== "number" ||
      !Number.isInteger(a.index) ||
      a.index < 0 ||
      a.index >= plan.installmentCount
    ) {
      fail(`${where} refers to a payment that doesn't exist.`);
    }
    return { index: a.index, cents: positiveInt(a.cents, "allocation", where) };
  });
  if (allocations.reduce((s, a) => s + a.cents, 0) !== amountCents) {
    fail(`${where} doesn't add up.`);
  }
  return {
    id: text(v.id, "id", where, 100),
    planId: plan.id,
    kind: "extra",
    amountCents,
    date: isoDate(v.date, "date", where),
    allocations,
    createdAt: text(v.createdAt, "createdAt", where, 100),
  };
}

export function parseSubscription(v: unknown, i: number): Subscription {
  const where = `Subscription ${i + 1}`;
  if (!isObject(v)) fail(`${where} isn't a valid subscription.`);
  if (typeof v.cycle !== "string" || !CYCLE_VALUES.has(v.cycle)) {
    fail(`${where} has an unknown billing cycle.`);
  }
  if (typeof v.status !== "string" || !STATUS_VALUES.has(v.status)) {
    fail(`${where} has an unknown status.`);
  }
  // An unknown category (from a newer version) becomes Other.
  const category =
    typeof v.category === "string" && CATEGORY_VALUES.has(v.category)
      ? (v.category as SubscriptionCategory)
      : "other";
  const priceCents = positiveInt(v.priceCents, "price", where);
  if (
    !Array.isArray(v.priceHistory) ||
    v.priceHistory.length > MAX_PRICE_POINTS
  ) {
    fail(`${where} has an invalid price history.`);
  }
  const history = sortedHistory(
    v.priceHistory.map((p) => {
      if (!isObject(p)) fail(`${where} has an invalid price history.`);
      return {
        date: isoDate(p.date, "price date", where),
        priceCents: positiveInt(p.priceCents, "price", where),
      };
    }),
  );
  const sub: StoredSubscription = {
    id: text(v.id, "id", where, 100),
    name: text(v.name, "name", where, 100),
    priceCents,
    cycle: v.cycle as BillingCycle,
    nextRenewal: isoDate(v.nextRenewal, "renewal date", where),
    status: v.status as StoredSubscriptionStatus,
    category,
    // A file with no history gets one: the current price, from the day it
    // was added. The current price is always the history's last.
    priceHistory: history.length
      ? history
      : [{ date: isoDate(v.nextRenewal, "renewal date", where), priceCents }],
    createdAt: text(v.createdAt, "createdAt", where, 100),
  };
  if (history.length && history.at(-1)!.priceCents !== priceCents) {
    fail(`${where}'s price doesn't match its price history.`);
  }
  // Free trials. A file without these fields (made before trials had a
  // switch) imports as not a trial, unless it has the old status "trial".
  if (v.isTrial !== undefined) {
    if (typeof v.isTrial !== "boolean") fail(`${where} has an invalid free trial setting.`);
    sub.isTrial = v.isTrial;
  }
  if (v.trialEndsOn !== undefined && v.trialEndsOn !== null) {
    sub.trialEndsOn = isoDate(v.trialEndsOn, "trial end date", where);
  }
  if (v.priceAfterTrial !== undefined && v.priceAfterTrial !== null) {
    sub.priceAfterTrial = positiveInt(v.priceAfterTrial, "price after the trial", where);
  }
  if (v.trialEnd !== undefined) {
    sub.trialEnd = isoDate(v.trialEnd, "trial end date", where);
  }
  const trial = sub.status === "trial" || sub.isTrial === true;
  if (trial && !sub.trialEndsOn && !sub.trialEnd) {
    fail(`${where} is a trial with no end date.`);
  }
  if (trial && sub.priceAfterTrial !== undefined && sub.priceAfterTrial !== priceCents) {
    fail(`${where}'s price after the trial doesn't match its price.`);
  }
  if (v.notes !== undefined) {
    if (typeof v.notes !== "string" || v.notes.length > MAX_TEXT) {
      fail(`${where} has invalid notes.`);
    }
    if (v.notes) sub.notes = v.notes;
  }
  return normalizeSubscription(sub);
}

const KIND_VALUES = new Set<string>(["charge", "payment", "transfer", "refund", "pending"]);

function parseTransaction(v: unknown, i: number): StoredTransaction {
  const where = `Imported transaction ${i + 1}`;
  if (!isObject(v)) fail(`${where} isn't valid.`);
  if (typeof v.amountCents !== "number" || !Number.isSafeInteger(v.amountCents)) {
    fail(`${where} has an invalid amount.`);
  }
  if (typeof v.kind !== "string" || !KIND_VALUES.has(v.kind)) fail(`${where} has an unknown kind.`);
  if (typeof v.merchantKey !== "string" || v.merchantKey.length > 200) {
    fail(`${where} has an invalid merchant key.`);
  }
  // Rebuild field by field so unknown properties are dropped.
  return {
    id: text(v.id, "id", where, 100),
    date: isoDate(v.date, "date", where),
    description: text(v.description, "description", where),
    amountCents: v.amountCents,
    kind: v.kind as StoredTransaction["kind"],
    merchant: text(v.merchant, "merchant", where, 200),
    merchantKey: v.merchantKey,
    account: text(v.account, "account", where, 100),
    importedAt: text(v.importedAt, "import time", where, 100),
  };
}

function parseDismissal(v: unknown, i: number): WatchdogDismissal {
  const where = `Dismissed finding ${i + 1}`;
  if (!isObject(v)) fail(`${where} isn't valid.`);
  return {
    id: text(v.id, "id", where, 300),
    dismissedAt: text(v.dismissedAt, "date", where, 100),
  };
}

const DEBT_TYPE_VALUES = new Set<string>(DEBT_TYPES.map((t) => t.value));
const BILL_CATEGORY_VALUES = new Set<string>(BILL_CATEGORIES.map((c) => c.value));
const MAX_EXTRAS = 500;

/** A list of { cents, <dateField> }: extra payments. 0 is allowed (it stops one). */
function parseExtras<K extends "from" | "date">(v: unknown, dateField: K, where: string) {
  if (!Array.isArray(v) || v.length > MAX_EXTRAS) fail(`${where} has invalid extra payments.`);
  return v.map((x) => {
    if (!isObject(x) || typeof x.cents !== "number" || !Number.isSafeInteger(x.cents) || x.cents < 0) {
      fail(`${where} has an invalid extra payment.`);
    }
    const date = isoDate(x[dateField], "extra payment date", where);
    return { [dateField]: date, cents: x.cents } as Record<K, string> & { cents: number };
  });
}

export function parseDebt(v: unknown, i: number): Debt {
  const where = `Debt ${i + 1}`;
  if (!isObject(v)) fail(`${where} isn't valid.`);
  if (typeof v.type !== "string" || !DEBT_TYPE_VALUES.has(v.type)) fail(`${where} has an unknown type.`);
  if (typeof v.aprPercent !== "number" || !Number.isFinite(v.aprPercent) || v.aprPercent < 0 || v.aprPercent > 100) {
    fail(`${where} has an invalid APR.`);
  }
  const paymentDay = positiveInt(v.paymentDay, "payment day", where);
  if (paymentDay > 31) fail(`${where} has an invalid payment day.`);
  const base = {
    id: text(v.id, "id", where, 100),
    name: text(v.name, "name", where, 100),
    ...(v.lender !== undefined && v.lender !== "" && { lender: text(v.lender, "lender", where, 100) }),
    aprPercent: v.aprPercent,
    paymentDay,
    amountCents: positiveInt(v.amountCents, "amount", where),
    startDate: isoDate(v.startDate, "start date", where),
    monthlyExtras: parseExtras(v.monthlyExtras ?? [], "from", where),
    lumpSums: parseExtras(v.lumpSums ?? [], "date", where),
    createdAt: text(v.createdAt, "createdAt", where, 100),
  };
  let debt: Debt;
  if (v.type === "card") {
    const p = v.payment;
    let payment: CardDebt["payment"];
    if (isObject(p) && p.kind === "minimum") payment = { kind: "minimum" };
    else if (isObject(p) && p.kind === "fixed") {
      payment = { kind: "fixed", cents: positiveInt(p.cents, "monthly payment", where) };
    } else fail(`${where} has an invalid monthly payment.`);
    debt = { type: "card", ...base, payment };
  } else {
    debt = {
      type: v.type as LoanType,
      ...base,
      termMonths: positiveInt(v.termMonths, "term", where),
    };
    for (const key of ["escrowCents", "pmiCents"] as const) {
      if (v.type === "mortgage" && v[key] !== undefined && v[key] !== 0) {
        debt[key] = positiveInt(v[key], key === "pmiCents" ? "PMI" : "escrow", where);
      }
    }
  }
  // The math's own checks (a term over 50 years, for one).
  try {
    debtSchedule(debt);
  } catch {
    fail(`${where} (${debt.name}) can't produce a payment schedule.`);
  }
  return debt;
}

export function parseBill(v: unknown, i: number): Bill {
  const where = `Bill ${i + 1}`;
  if (!isObject(v)) fail(`${where} isn't valid.`);
  if (typeof v.frequency !== "string" || !CYCLE_VALUES.has(v.frequency)) {
    fail(`${where} has an unknown frequency.`);
  }
  return {
    id: text(v.id, "id", where, 100),
    name: text(v.name, "name", where, 100),
    amountCents: positiveInt(v.amountCents, "amount", where),
    frequency: v.frequency as BillingCycle,
    dueDate: isoDate(v.dueDate, "due date", where),
    // An unknown category (from a newer version) becomes Other.
    category:
      typeof v.category === "string" && BILL_CATEGORY_VALUES.has(v.category)
        ? (v.category as BillCategory)
        : "other",
    createdAt: text(v.createdAt, "createdAt", where, 100),
  };
}

/**
 * An optional list section: absent stays absent (the import keeps what's
 * stored); present has to be a list of at most `max` items with no id twice.
 */
function parseSection<T extends { id: string }>(
  v: unknown,
  name: string,
  max: number,
  parse: (item: unknown, i: number) => T,
): T[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) fail(`That backup's ${name} aren't valid.`);
  if (v.length > max) fail(`That backup has too many ${name}.`);
  const items = v.map(parse);
  if (new Set(items.map((x) => x.id)).size !== items.length) {
    fail(`That backup lists the same ${name.replace(/s$/, "")} twice.`);
  }
  return items;
}

export function parsePaySchedule(v: unknown): PaySchedule | null {
  if (v === null || v === undefined) return null;
  const where = "The pay schedule";
  if (!isObject(v)) fail(`${where} isn't valid.`);
  if (typeof v.frequency !== "string" || !FREQUENCY_VALUES.has(v.frequency)) {
    fail(`${where} has an unknown frequency.`);
  }
  return {
    frequency: v.frequency as PayFrequency,
    nextPayDate: isoDate(v.nextPayDate, "next payday", where),
    netPayCents: positiveInt(v.netPayCents, "take-home pay", where),
  };
}

/** Validates an imported file. Never throws. */
export function parseBackup(raw: string): ParseBackupResult {
  if (raw.length > MAX_BACKUP_BYTES) {
    return {
      ok: false,
      error: "That file is too large to be a Stacked backup.",
    };
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: "That file isn't valid JSON." };
  }

  try {
    if (!isObject(json) || json.app !== BACKUP_APP) {
      fail("That file isn't a Stacked backup.");
    }
    if (json.version !== BACKUP_VERSION) {
      fail("That backup was made by a different version of Stacked.");
    }
    if (!Array.isArray(json.plans) || !Array.isArray(json.paymentStatuses)) {
      fail("That backup is missing its plans.");
    }
    if (json.plans.length > MAX_PLANS) fail("That backup has too many plans.");

    const plans = json.plans.map(parsePlan);
    const plansById = new Map(plans.map((p) => [p.id, p]));
    if (plansById.size !== plans.length) {
      fail("That backup has two plans with the same id.");
    }

    const paymentStatuses = json.paymentStatuses.map((s, i) =>
      parseStatus(s, i, plansById),
    );
    const keys = new Set(paymentStatuses.map((s) => `${s.planId}#${s.index}`));
    if (keys.size !== paymentStatuses.length) {
      fail("That backup lists the same payment twice.");
    }

    if (json.extraPayments !== undefined && !Array.isArray(json.extraPayments)) {
      fail("That backup's extra payments aren't valid.");
    }
    const extraPayments = (json.extraPayments ?? []).map((e: unknown, i: number) =>
      parseExtra(e, i, plansById),
    );
    if (new Set(extraPayments.map((e) => e.id)).size !== extraPayments.length) {
      fail("That backup lists the same extra payment twice.");
    }

    if (json.subscriptions !== undefined && !Array.isArray(json.subscriptions)) {
      fail("That backup's subscriptions aren't valid.");
    }
    if ((json.subscriptions?.length ?? 0) > MAX_SUBSCRIPTIONS) {
      fail("That backup has too many subscriptions.");
    }
    // No section at all (a file from before subscriptions) stays absent, so
    // the import leaves the user's subscriptions alone. See keepsSubscriptions.
    const subscriptions: Subscription[] | undefined = json.subscriptions?.map(
      (v: unknown, i: number) => parseSubscription(v, i),
    );
    const subIds = new Set(subscriptions?.map((x) => x.id));
    if (subscriptions && subIds.size !== subscriptions.length) {
      fail("That backup has two subscriptions with the same id.");
    }

    const transactions = parseSection(json.transactions, "imported transactions", MAX_TRANSACTIONS, parseTransaction);
    const watchdogDismissals = parseSection(
      json.watchdogDismissals,
      "dismissed findings",
      MAX_DISMISSALS,
      parseDismissal,
    );

    const debts = parseSection(json.debts, "debts", MAX_DEBTS, parseDebt);
    const bills = parseSection(json.bills, "bills", MAX_BILLS, parseBill);

    const paySchedule = parsePaySchedule(json.paySchedule);
    const exportedOn =
      typeof json.exportedAt === "string" &&
      isISODate(json.exportedAt.slice(0, 10))
        ? json.exportedAt.slice(0, 10)
        : null;

    return {
      ok: true,
      data: {
        plans,
        paymentStatuses,
        extraPayments,
        paySchedule,
        ...(subscriptions && { subscriptions }),
        ...(transactions && { transactions }),
        ...(watchdogDismissals && { watchdogDismissals }),
        ...(debts && { debts }),
        ...(bills && { bills }),
      },
      summary: {
        planCount: plans.length,
        subscriptionCount: subscriptions?.length ?? 0,
        transactionCount: transactions?.length ?? 0,
        hasPaySchedule: paySchedule !== null,
        exportedOn,
      },
    };
  } catch (e) {
    if (e instanceof BackupError) return { ok: false, error: e.message };
    throw e;
  }
}
