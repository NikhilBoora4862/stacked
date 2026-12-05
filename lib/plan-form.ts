import { formDateError } from "./dates";
import type { Plan, PlanType, Provider } from "./types";

/*
 * Pure form logic for adding/editing a plan: presets, parsing, validation.
 * Form fields are kept as strings (what inputs give us) and converted here.
 */

export interface PlanFormValues {
  provider: Provider;
  merchant: string;
  /** Dollars as typed, e.g. "129.99". */
  amount: string;
  planType: PlanType;
  startDate: string;
  installmentCount: string;
  /** Percent as typed, e.g. "15" or "29.99". Monthly only. */
  apr: string;
  firstPaymentAtPurchase: boolean;
  notes: string;
}

export type PlanFormField = keyof PlanFormValues;
export type PlanFormErrors = Partial<Record<PlanFormField, string>>;

export const PROVIDERS: { value: Provider; label: string }[] = [
  { value: "afterpay", label: "Afterpay" },
  { value: "klarna", label: "Klarna" },
  { value: "affirm", label: "Affirm" },
  { value: "paypal", label: "PayPal Pay in 4" },
  { value: "sezzle", label: "Sezzle" },
  { value: "zip", label: "Zip" },
  { value: "other", label: "Other" },
];

export const PLAN_TYPES: { value: PlanType; label: string }[] = [
  { value: "pay_in_4", label: "Pay in 4 (every 2 weeks)" },
  { value: "pay_in_30", label: "Pay in 30 days" },
  { value: "monthly", label: "Monthly installments" },
];

export function providerLabel(provider: Provider): string {
  return PROVIDERS.find((p) => p.value === provider)?.label ?? provider;
}

export const MONTHLY_MIN_INSTALLMENTS = 3;
export const MONTHLY_MAX_INSTALLMENTS = 48;
/** The largest amount the forms accept: $1,000,000. */
export const MAX_AMOUNT_CENTS = 100_000_000;

interface PlanTypeDefaults {
  installmentCount: number;
  /** Count can't be changed for this plan type. */
  countLocked: boolean;
  firstPaymentAtPurchase: boolean;
}

export const PLAN_TYPE_DEFAULTS: Record<PlanType, PlanTypeDefaults> = {
  pay_in_4: { installmentCount: 4, countLocked: true, firstPaymentAtPurchase: true },
  pay_in_30: { installmentCount: 1, countLocked: true, firstPaymentAtPurchase: false },
  monthly: { installmentCount: 12, countLocked: false, firstPaymentAtPurchase: false },
};

export const PROVIDER_PRESETS: Record<
  Provider,
  { planType: PlanType; installmentCount: number; firstPaymentAtPurchase: boolean; apr: string }
> = {
  afterpay: { planType: "pay_in_4", installmentCount: 4, firstPaymentAtPurchase: true, apr: "" },
  klarna: { planType: "pay_in_4", installmentCount: 4, firstPaymentAtPurchase: true, apr: "" },
  affirm: { planType: "monthly", installmentCount: 12, firstPaymentAtPurchase: false, apr: "0" },
  paypal: { planType: "pay_in_4", installmentCount: 4, firstPaymentAtPurchase: true, apr: "" },
  sezzle: { planType: "pay_in_4", installmentCount: 4, firstPaymentAtPurchase: true, apr: "" },
  zip: { planType: "pay_in_4", installmentCount: 4, firstPaymentAtPurchase: true, apr: "" },
  other: { planType: "pay_in_4", installmentCount: 4, firstPaymentAtPurchase: true, apr: "" },
};

export function defaultFormValues(today: string): PlanFormValues {
  return applyProviderPreset(
    {
      provider: "afterpay",
      merchant: "",
      amount: "",
      planType: "pay_in_4",
      startDate: today,
      installmentCount: "4",
      apr: "",
      firstPaymentAtPurchase: true,
      notes: "",
    },
    "afterpay",
  );
}

/** Picking a provider applies its typical plan shape. */
export function applyProviderPreset(
  values: PlanFormValues,
  provider: Provider,
): PlanFormValues {
  const preset = PROVIDER_PRESETS[provider];
  return {
    ...values,
    provider,
    planType: preset.planType,
    installmentCount: String(preset.installmentCount),
    firstPaymentAtPurchase: preset.firstPaymentAtPurchase,
    apr: preset.apr,
  };
}

/** Picking a plan type resets the fields that depend on it. */
export function applyPlanType(
  values: PlanFormValues,
  planType: PlanType,
): PlanFormValues {
  const d = PLAN_TYPE_DEFAULTS[planType];
  return {
    ...values,
    planType,
    installmentCount: String(d.installmentCount),
    firstPaymentAtPurchase: d.firstPaymentAtPurchase,
    apr: planType === "monthly" ? values.apr || "0" : "",
  };
}

export function planToFormValues(plan: Plan): PlanFormValues {
  return {
    provider: plan.provider,
    merchant: plan.merchant,
    amount: centsToDollarInput(plan.purchaseCents),
    planType: plan.planType,
    startDate: plan.startDate,
    installmentCount: String(plan.installmentCount),
    apr: plan.planType === "monthly" ? String(plan.aprPercent ?? 0) : "",
    firstPaymentAtPurchase: plan.firstPaymentAtPurchase,
    notes: plan.notes ?? "",
  };
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

const DOLLARS_RE = /^(\d*)(?:\.(\d{0,2}))?$/;

/**
 * "1,234.5" → 123450. Parses the string directly so no float math touches
 * money. Returns null for anything that isn't a non-negative amount with at
 * most 2 decimal places.
 */
export function parseDollarsToCents(input: string): number | null {
  const cleaned = input.trim().replace(/^\$/, "").replace(/,/g, "");
  const match = DOLLARS_RE.exec(cleaned);
  if (!match) return null;
  const [, whole, frac = ""] = match;
  if (whole === "" && frac === "") return null;
  const cents = Number(whole || "0") * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** 123450 → "1234.50" (for prefilling an input, so no thousands separators). */
export function centsToDollarInput(cents: number): string {
  const whole = Math.floor(cents / 100);
  const frac = String(cents % 100).padStart(2, "0");
  return `${whole}.${frac}`;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export type PlanFormResult =
  | { ok: true; plan: Plan }
  | { ok: false; errors: PlanFormErrors };

/**
 * Validates form values and builds a Plan. `id` and `createdAt` come from
 * the caller: new ones on create, the existing plan's on edit. The purchase
 * date must be from 2000 to a year after `today`.
 */
export function validatePlanForm(
  values: PlanFormValues,
  meta: { id: string; createdAt: string },
  today: string,
): PlanFormResult {
  const errors: PlanFormErrors = {};

  const merchant = values.merchant.trim();
  if (!merchant) errors.merchant = "Enter where you bought it.";
  else if (merchant.length > 80) errors.merchant = "Keep it under 80 characters.";

  const purchaseCents = parseDollarsToCents(values.amount);
  if (values.amount.trim() === "") errors.amount = "Enter the purchase amount.";
  else if (purchaseCents === null) errors.amount = "Enter an amount like 129.99.";
  else if (purchaseCents <= 0) errors.amount = "Amount must be more than $0.";
  else if (purchaseCents > MAX_AMOUNT_CENTS) errors.amount = "That amount looks too large.";

  const dateError = formDateError(values.startDate, today, "Pick a purchase date.");
  if (dateError) errors.startDate = dateError;

  const typeDefaults = PLAN_TYPE_DEFAULTS[values.planType];
  let installmentCount = typeDefaults.installmentCount;
  let aprPercent: number | undefined;

  if (values.planType === "monthly") {
    const n = Number(values.installmentCount);
    if (
      !/^\d+$/.test(values.installmentCount.trim()) ||
      n < MONTHLY_MIN_INSTALLMENTS ||
      n > MONTHLY_MAX_INSTALLMENTS
    ) {
      errors.installmentCount = `Choose ${MONTHLY_MIN_INSTALLMENTS}–${MONTHLY_MAX_INSTALLMENTS} months.`;
    } else {
      installmentCount = n;
    }

    const aprText = values.apr.trim() === "" ? "0" : values.apr.trim().replace(/%$/, "");
    const apr = Number(aprText);
    if (!/^\d+(\.\d{1,2})?$/.test(aprText) || apr > 100) {
      errors.apr = "Enter an APR from 0 to 100.";
    } else {
      aprPercent = apr;
    }
  }

  // Every payment needs at least a cent: $0.01 on pay in 4 would be $0.01
  // and three $0.00 payments.
  if (
    !errors.amount &&
    !errors.installmentCount &&
    purchaseCents !== null &&
    purchaseCents < installmentCount
  ) {
    errors.amount = `That's too small to split into ${installmentCount} payments.`;
  }

  const notes = values.notes.trim();
  if (notes.length > 500) errors.notes = "Keep notes under 500 characters.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const plan: Plan = {
    id: meta.id,
    provider: values.provider,
    merchant,
    purchaseCents: purchaseCents as number,
    planType: values.planType,
    startDate: values.startDate,
    installmentCount,
    firstPaymentAtPurchase:
      values.planType === "pay_in_4" ? values.firstPaymentAtPurchase : false,
    createdAt: meta.createdAt,
  };
  if (aprPercent !== undefined) plan.aprPercent = aprPercent;
  if (notes) plan.notes = notes;
  return { ok: true, plan };
}

/*
 * "More details" in the plan form: the plan type, the first-payment switch
 * and notes. The provider's preset fills the first two, so they start
 * hidden, unless the plan already differs from its preset or has a note.
 */

/** Whether the form's secondary fields hold anything beyond the provider's preset. */
export function hasMoreDetails(values: PlanFormValues): boolean {
  const preset = PROVIDER_PRESETS[values.provider];
  return (
    values.notes.trim() !== "" ||
    values.planType !== preset.planType ||
    (values.planType === "pay_in_4" &&
      values.firstPaymentAtPurchase !== preset.firstPaymentAtPurchase)
  );
}

/** What's behind "More details", in a line: "Pay in 4, first payment at checkout". */
export function moreDetailsSummary(values: PlanFormValues): string {
  const parts: string[] = [
    values.planType === "pay_in_4"
      ? "Pay in 4"
      : values.planType === "pay_in_30"
        ? "Pay in 30 days"
        : "Monthly",
  ];
  if (values.planType === "pay_in_4") {
    parts.push(
      values.firstPaymentAtPurchase ? "first payment at checkout" : "first payment in 2 weeks",
    );
  }
  if (values.notes.trim()) parts.push("a note");
  return parts.join(", ");
}
