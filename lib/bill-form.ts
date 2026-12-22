import { formDateError } from "./dates";
import { nextBillDate } from "./bills";
import { centsToDollarInput, MAX_AMOUNT_CENTS, parseDollarsToCents } from "./plan-form";
import type { Bill, BillCategory, BillingCycle, ISODate } from "./types";

/* The Add and Edit bill form: values as typed, and validation. Pure. */

export interface BillFormValues {
  name: string;
  amount: string;
  frequency: BillingCycle;
  dueDate: ISODate;
  category: BillCategory;
}

export type BillFormErrors = Partial<Record<keyof BillFormValues, string>>;

export function defaultBillValues(today: ISODate): BillFormValues {
  return { name: "", amount: "", frequency: "monthly", dueDate: today, category: "utilities" };
}

export function billToFormValues(bill: Bill, today: ISODate): BillFormValues {
  return {
    name: bill.name,
    amount: centsToDollarInput(bill.amountCents),
    frequency: bill.frequency,
    dueDate: nextBillDate(bill, today),
    category: bill.category,
  };
}

export type BillFormResult = { ok: true; bill: Bill } | { ok: false; errors: BillFormErrors };

export function validateBillForm(
  values: BillFormValues,
  meta: { id: string; createdAt: string },
  today: ISODate,
  existing?: Bill,
): BillFormResult {
  const errors: BillFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = "Enter a name, like Electric.";
  else if (name.length > 100) errors.name = "Keep the name under 100 characters.";
  const amountCents = parseDollarsToCents(values.amount);
  if (amountCents === null || amountCents <= 0) errors.amount = "Enter an amount, like 84.20.";
  else if (amountCents > MAX_AMOUNT_CENTS) errors.amount = "That amount looks too large.";
  const dateError = formDateError(values.dueDate, today, "Pick the next day it's due.");
  if (dateError) errors.dueDate = dateError;
  if (Object.keys(errors).length > 0 || amountCents === null) return { ok: false, errors };

  // The next due date wasn't changed: keep the stored one, so a bill on the
  // 31st edited in February stays on the 31st.
  const sameDates =
    existing !== undefined &&
    existing.frequency === values.frequency &&
    nextBillDate(existing, today) === values.dueDate;
  return {
    ok: true,
    bill: {
      id: meta.id,
      name,
      amountCents,
      frequency: values.frequency,
      dueDate: sameDates ? existing.dueDate : values.dueDate,
      category: values.category,
      createdAt: meta.createdAt,
    },
  };
}
