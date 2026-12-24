"use client";

import { useState } from "react";
import { describedBy, Field } from "@/components/form-field";
import { MoneyField } from "@/components/money-field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useShake } from "@/components/use-shake";
import { useSyncsHere } from "@/components/sync/sync-store";
import { validateBillForm, type BillFormValues } from "@/lib/bill-form";
import { BILL_CATEGORIES, BILL_FREQUENCIES } from "@/lib/bills";
import { EARLIEST_DATE, latestFormDate } from "@/lib/dates";
import { DELETE_BILL_FAILED, removedFrom } from "@/lib/messages";
import type { Bill, BillCategory, BillingCycle, ISODate } from "@/lib/types";
import { RecordForm } from "./record-form";

/** Add or edit a bill. */
export function BillForm({
  initialValues,
  meta,
  existing,
  today,
  onSubmit,
  onDelete,
}: {
  initialValues: BillFormValues;
  meta: { id: string; createdAt: string };
  existing?: Bill;
  today: ISODate;
  onSubmit: (bill: Bill, saved: () => Promise<void>) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const synced = useSyncsHere();
  const [values, setValues] = useState(initialValues);
  const [showErrors, setShowErrors] = useState(false);
  const { shake, shakeProps } = useShake();
  const result = validateBillForm(values, meta, today, existing);
  const errors = showErrors && !result.ok ? result.errors : {};
  const set = <K extends keyof BillFormValues>(field: K, value: BillFormValues[K]) =>
    setValues((v) => ({ ...v, [field]: value }));

  return (
    <RecordForm
      submitLabel={existing ? "Save changes" : "Add bill"}
      submit={() => {
        setShowErrors(true);
        if (!result.ok) {
          if (result.errors.amount) shake();
          return null;
        }
        return (saved) => onSubmit(result.bill, saved);
      }}
      remove={
        existing && onDelete
          ? {
              label: "Delete bill",
              title: `Delete ${existing.name}?`,
              description: `This removes it from ${removedFrom(synced)}. You can undo it for a few seconds afterwards.`,
              failed: DELETE_BILL_FAILED,
              onDelete,
            }
          : undefined
      }
    >
      <Field id="bill-name" label="Name" error={errors.name}>
        <Input
          id="bill-name"
          className="h-11 text-base"
          placeholder="e.g. Electric"
          autoComplete="off"
          value={values.name}
          aria-invalid={!!errors.name}
          aria-describedby={describedBy("bill-name", { error: errors.name })}
          onChange={(e) => set("name", e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <MoneyField
          id="bill-amount"
          label="Amount"
          value={values.amount}
          error={errors.amount}
          shake={shakeProps}
          onChange={(v) => set("amount", v)}
        />
        <Field id="bill-frequency" label="How often">
          <NativeSelect
            id="bill-frequency"
            value={values.frequency}
            onChange={(e) => set("frequency", e.target.value as BillingCycle)}
          >
            {BILL_FREQUENCIES.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="bill-due" label="Next due" error={errors.dueDate}>
          <Input
            id="bill-due"
            type="date"
            min={EARLIEST_DATE}
            max={latestFormDate(today)}
            className="h-11 text-base"
            value={values.dueDate}
            aria-invalid={!!errors.dueDate}
            aria-describedby={describedBy("bill-due", { error: errors.dueDate })}
            onChange={(e) => set("dueDate", e.target.value)}
          />
        </Field>
        <Field id="bill-category" label="Category">
          <NativeSelect
            id="bill-category"
            value={values.category}
            onChange={(e) => set("category", e.target.value as BillCategory)}
          >
            {BILL_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <p className="-mt-2 text-[13px] text-muted">
        For a bill that changes, like electric, use what it usually comes to.
      </p>
    </RecordForm>
  );
}
