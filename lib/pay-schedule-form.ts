import { formDateError, isISODate } from "./dates";
import {
  centsToDollarInput,
  MAX_AMOUNT_CENTS,
  parseDollarsToCents,
} from "./plan-form";
import type { PayFrequency, PaySchedule } from "./types";

/*
 * Pure form logic for the pay schedule. Fields stay strings (what inputs give
 * us) and are converted here.
 */

export interface PayScheduleFormValues {
  frequency: PayFrequency;
  nextPayDate: string;
  /** Dollars as typed, e.g. "1,100.00". */
  takeHome: string;
}

export type PayScheduleFormField = keyof PayScheduleFormValues;
export type PayScheduleFormErrors = Partial<
  Record<PayScheduleFormField, string>
>;

export const PAY_FREQUENCIES: {
  value: PayFrequency;
  label: string;
  hint: string;
}[] = [
  { value: "weekly", label: "Weekly", hint: "Every 7 days." },
  { value: "biweekly", label: "Every 2 weeks", hint: "Every 14 days." },
  {
    value: "semimonthly",
    label: "Twice a month",
    hint: "The 15th and the last day of the month, or the Friday before when that's a weekend.",
  },
  {
    value: "monthly",
    label: "Monthly",
    hint: "Same day each month (the last day in shorter months).",
  },
];

export function frequencyLabel(frequency: PayFrequency): string {
  return PAY_FREQUENCIES.find((f) => f.value === frequency)?.label ?? frequency;
}

export const EMPTY_PAY_SCHEDULE_FORM: PayScheduleFormValues = {
  frequency: "biweekly",
  nextPayDate: "",
  takeHome: "",
};

export function payScheduleToFormValues(
  schedule: PaySchedule,
): PayScheduleFormValues {
  return {
    frequency: schedule.frequency,
    nextPayDate: schedule.nextPayDate,
    takeHome: centsToDollarInput(schedule.netPayCents),
  };
}

export type PayScheduleFormResult =
  | { ok: true; schedule: PaySchedule }
  | { ok: false; errors: PayScheduleFormErrors };

/** The next payday must be from 2000 to a year after `today`. */
export function validatePayScheduleForm(
  values: PayScheduleFormValues,
  today: string,
): PayScheduleFormResult {
  const errors: PayScheduleFormErrors = {};

  if (!PAY_FREQUENCIES.some((f) => f.value === values.frequency)) {
    errors.frequency = "Choose how often you're paid.";
  }

  const nextPayDate = values.nextPayDate.trim();
  const dateError = formDateError(nextPayDate, today, "Pick your next payday.");
  if (dateError) errors.nextPayDate = dateError;

  const netPayCents = parseDollarsToCents(values.takeHome);
  if (netPayCents === null || netPayCents <= 0) {
    errors.takeHome = "Enter your take-home pay per paycheck.";
  } else if (netPayCents > MAX_AMOUNT_CENTS) {
    errors.takeHome = "That amount looks too large.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    schedule: {
      frequency: values.frequency,
      nextPayDate,
      netPayCents: netPayCents as number,
    },
  };
}

/**
 * True when the entered payday has already passed. Allowed (the schedule rolls
 * forward), but worth a hint on the form.
 */
export function isPastPayDate(nextPayDate: string, today: string): boolean {
  return isISODate(nextPayDate) && nextPayDate < today;
}
