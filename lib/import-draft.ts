import { tabStorage, type DraftStorage } from "./check-draft";
import { isISODate } from "./dates";
import { PROVIDERS, type PlanFormValues } from "./plan-form";

/*
 * Add this plan, from Import a statement: the report fills in a plan and
 * hands it to Add plan (/plans/new?from=import) through this tab's
 * sessionStorage, so no amount goes in the URL. Forgotten once the plan is
 * saved.
 */

export const IMPORT_PLAN_KEY = "stacked:import-plan";

export function saveImportPlan(values: PlanFormValues, storage: DraftStorage | null = tabStorage()): void {
  try {
    storage?.setItem(IMPORT_PLAN_KEY, JSON.stringify(values));
  } catch {
    // Full or blocked: Add plan opens empty instead.
  }
}

export function clearImportPlan(storage: DraftStorage | null = tabStorage()): void {
  try {
    storage?.removeItem(IMPORT_PLAN_KEY);
  } catch {
    // blocked: nothing to clear
  }
}

/** The plan handed over, or null when there's none or it isn't one we wrote. */
export function loadImportPlan(storage: DraftStorage | null = tabStorage()): PlanFormValues | null {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(IMPORT_PLAN_KEY) ?? null;
  } catch {
    return null;
  }
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  const text = (k: string, max = 80) => typeof o[k] === "string" && (o[k] as string).length <= max;
  if (
    !PROVIDERS.some((p) => p.value === o.provider) ||
    !["pay_in_4", "pay_in_30", "monthly"].includes(o.planType as string) ||
    !text("merchant") ||
    !text("amount", 20) ||
    !text("installmentCount", 4) ||
    !text("apr", 10) ||
    !text("notes", 500) ||
    typeof o.firstPaymentAtPurchase !== "boolean" ||
    typeof o.startDate !== "string" ||
    !isISODate(o.startDate)
  ) {
    return null;
  }
  return {
    provider: o.provider as PlanFormValues["provider"],
    merchant: o.merchant as string,
    amount: o.amount as string,
    planType: o.planType as PlanFormValues["planType"],
    startDate: o.startDate,
    installmentCount: o.installmentCount as string,
    apr: o.apr as string,
    firstPaymentAtPurchase: o.firstPaymentAtPurchase,
    notes: o.notes as string,
  };
}
