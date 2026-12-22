import { formDateError } from "./dates";
import { debtExtras, debtSchedule, type DebtPlan } from "./debts";
import { formatDueDate, formatCents } from "./format";
import { MAX_DEBT_CENTS } from "./debt-form";
import { extraEffect, extraOn, withMonthlyExtra, type ExtraEffect, type Extras } from "./loans";
import { parseDollarsToCents } from "./plan-form";
import type { Debt, ISODate } from "./types";

/*
 * "What if I paid more?" on a debt's page. Pure: it works out the schedule
 * with an extra monthly amount and a one-time payment, against the same
 * debt with nothing extra from today on. Saving is a separate step.
 */

export interface ExtraValues {
  /** Extra each month, dollars as typed. Blank is $0. */
  monthly: string;
  /** One-time payment, dollars as typed. Blank is none. */
  lump: string;
  lumpDate: ISODate;
}

export type ExtraErrors = Partial<Record<keyof ExtraValues, string>>;

export interface ExtraSimulation {
  /** The debt's extra payments with these in place: what saving stores. */
  extras: Required<Extras>;
  before: DebtPlan;
  after: DebtPlan;
  effect: ExtraEffect;
  /** "Pay $100 more a month: done Mar 2049 instead of Jun 2053, saves $18,402 in interest." */
  sentence: string | null;
  /** Something here isn't saved yet. */
  changed: boolean;
}

/** The monthly extra in force on `today`, as saved. */
export function currentExtra(debt: Debt, today: ISODate): number {
  return extraOn(debt.monthlyExtras, today);
}

function parseExtra(text: string): number | null {
  if (text.trim() === "") return 0;
  const cents = parseDollarsToCents(text);
  return cents !== null && cents <= MAX_DEBT_CENTS ? cents : null;
}

/** "$100", or "$99.50" when there are cents. */
export function shortDollars(cents: number): string {
  return formatCents(cents).replace(/\.00$/, "");
}

/** To the whole dollar: these are estimates. */
export function wholeDollars(cents: number): string {
  return shortDollars(Math.round(cents / 100) * 100);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Mar 2049". */
export function shortMonth(date: ISODate): string {
  return `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
}

export function simulateExtra(
  debt: Debt,
  values: ExtraValues,
  today: ISODate,
): { ok: true; simulation: ExtraSimulation } | { ok: false; errors: ExtraErrors } {
  const errors: ExtraErrors = {};
  const monthlyCents = parseExtra(values.monthly);
  const lumpCents = parseExtra(values.lump);
  if (monthlyCents === null) errors.monthly = "Enter an amount like 100.";
  if (lumpCents === null) errors.lump = "Enter an amount like 1000.";
  if (lumpCents) {
    const dateError = formDateError(values.lumpDate, today, "Pick the day you'd pay it.");
    if (dateError) errors.lumpDate = dateError;
    else if (values.lumpDate < today) errors.lumpDate = "Pick today or a later day.";
  }
  if (monthlyCents === null || lumpCents === null || Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  const saved = debtExtras(debt);
  const savedLumps = saved.lumpSums ?? [];
  const extras = {
    monthly: withMonthlyExtra(saved.monthly, monthlyCents, today),
    lumpSums: lumpCents > 0 ? [...savedLumps, { date: values.lumpDate, cents: lumpCents }] : savedLumps,
  };
  // Without: what's already been paid stays, and nothing extra from today.
  const before = debtSchedule(debt, {
    monthly: withMonthlyExtra(saved.monthly, 0, today),
    lumpSums: savedLumps,
  });
  const after = debtSchedule(debt, extras);
  const effect = extraEffect(before, after);
  return {
    ok: true,
    simulation: {
      extras,
      before,
      after,
      effect,
      sentence: sentence(monthlyCents, lumpCents, values.lumpDate, today, before, after, effect),
      changed: monthlyCents !== currentExtra(debt, today) || lumpCents > 0,
    },
  };
}

function sentence(
  monthlyCents: number,
  lumpCents: number,
  lumpDate: ISODate,
  today: ISODate,
  before: DebtPlan,
  after: DebtPlan,
  effect: ExtraEffect,
): string | null {
  const parts = [
    monthlyCents > 0 ? `${shortDollars(monthlyCents)} more a month` : null,
    lumpCents > 0 ? `${shortDollars(lumpCents)} on ${formatDueDate(lumpDate, today)}` : null,
  ].filter((p) => p !== null);
  if (parts.length === 0) return null;
  const pay = `Pay ${parts.join(" and ")}`;
  if (!after.payoffDate) return `${pay}: ${lowerFirst(after.note ?? "")}.`;
  if (!before.payoffDate) return `${pay}: done ${shortMonth(after.payoffDate)}. Without it, ${lowerFirst(before.note ?? "")}.`;
  const saves =
    (effect.interestSavedCents ?? 0) > 0 ? `, saves ${wholeDollars(effect.interestSavedCents!)} in interest` : "";
  if (!effect.monthsSaved) return `${pay}: still done ${shortMonth(after.payoffDate)}${saves}.`;
  return `${pay}: done ${shortMonth(after.payoffDate)} instead of ${shortMonth(before.payoffDate)}${saves}.`;
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
