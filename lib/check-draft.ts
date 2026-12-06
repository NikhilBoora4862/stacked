import { isISODate } from "./dates";
import { PROVIDERS } from "./plan-form";
import type { CheckFormValues } from "./simulate";

/*
 * The /check form, kept for this tab in sessionStorage: coming back from
 * Add plan finds it as it was, and "Add this plan" hands it to Add plan
 * without putting a price in the URL. It is never written to the database.
 */

export const CHECK_DRAFT_KEY = "stacked:check";

export interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function tabStorage(): DraftStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null; // storage blocked
  }
}

export function saveCheckDraft(
  values: CheckFormValues,
  storage: DraftStorage | null = tabStorage(),
): void {
  try {
    storage?.setItem(CHECK_DRAFT_KEY, JSON.stringify(values));
  } catch {
    // Full or blocked: the form still works, it just isn't remembered.
  }
}

/** Forget the form: the plan it held was added. */
export function clearCheckDraft(storage: DraftStorage | null = tabStorage()): void {
  try {
    storage?.removeItem(CHECK_DRAFT_KEY);
  } catch {
    // blocked: nothing to clear
  }
}

/** The saved form, or null when there's none or it isn't one we wrote. */
export function loadCheckDraft(
  storage: DraftStorage | null = tabStorage(),
): CheckFormValues | null {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(CHECK_DRAFT_KEY) ?? null;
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
  const text = (k: string) => typeof o[k] === "string" && (o[k] as string).length <= 40;
  if (
    !PROVIDERS.some((p) => p.value === o.provider) ||
    (o.split !== "pay_in_4" && o.split !== "monthly") ||
    !text("amount") ||
    !text("months") ||
    !text("apr") ||
    typeof o.startDate !== "string" ||
    !isISODate(o.startDate)
  ) {
    return null;
  }
  return {
    provider: o.provider as CheckFormValues["provider"],
    amount: o.amount as string,
    split: o.split,
    months: o.months as string,
    apr: o.apr as string,
    startDate: o.startDate,
  };
}
