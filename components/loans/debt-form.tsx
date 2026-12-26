"use client";

import { useId, useState } from "react";
import { describedBy, Field } from "@/components/form-field";
import { MoneyField } from "@/components/money-field";
import { SegmentedControl } from "@/components/segmented-control";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useShake } from "@/components/use-shake";
import { useSyncsHere } from "@/components/sync/sync-store";
import { EARLIEST_DATE, latestFormDate } from "@/lib/dates";
import {
  debtFields,
  debtPreview,
  NAME_EXAMPLE,
  validateDebtForm,
  withDebtType,
  withStatementAmount,
  type DebtFormField,
  type DebtFormValues,
} from "@/lib/debt-form";
import { DEBT_TYPES, ESTIMATE_NOTE } from "@/lib/debts";
import { formatCents } from "@/lib/format";
import { DELETE_LOAN_FAILED, removedFrom } from "@/lib/messages";
import type { Debt, DebtType, ISODate } from "@/lib/types";
import { RecordForm } from "./record-form";

/** Add or edit a loan or card: pick a type, and only its fields show. */
export function DebtForm({
  initialValues,
  meta,
  existing,
  today,
  onSubmit,
  onDelete,
}: {
  initialValues: DebtFormValues;
  meta: { id: string; createdAt: string };
  existing?: Debt;
  today: ISODate;
  onSubmit: (debt: Debt, saved: () => Promise<void>) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const synced = useSyncsHere();
  const [values, setValues] = useState(initialValues);
  const [amountTouched, setAmountTouched] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const { shake, shakeProps } = useShake();

  const result = validateDebtForm(values, meta, today, existing);
  const errors = showErrors && !result.ok ? result.errors : {};
  const fields = new Set(debtFields(values));
  const card = values.type === "card";
  // Its own ids: a page you've left can still have one of these open.
  const form = useId();
  const id = (field: string) => `${form}-${field}`;
  const update = (next: DebtFormValues, touched = amountTouched) =>
    setValues(withStatementAmount(next, touched));
  const set = <K extends DebtFormField>(field: K, value: DebtFormValues[K]) => {
    const touched = amountTouched || field === "amount";
    setAmountTouched(touched);
    update({ ...values, [field]: value }, touched);
  };

  /** A text field, when this type has it. */
  const text = (
    field: DebtFormField,
    label: string,
    props: { hint?: string; placeholder?: string; suffix?: string; inputMode?: "decimal" | "numeric" } = {},
  ) =>
    fields.has(field) && (
      <Field id={id(field)} label={label} error={errors[field]} hint={props.hint}>
        <div className="relative">
          <Input
            id={id(field)}
            className="h-11 text-base tabular-nums"
            placeholder={props.placeholder}
            inputMode={props.inputMode}
            autoComplete="off"
            value={values[field]}
            aria-invalid={!!errors[field]}
            aria-describedby={describedBy(id(field), { error: errors[field], hint: props.hint })}
            onChange={(e) => set(field, e.target.value as never)}
          />
          {props.suffix && (
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
            >
              {props.suffix}
            </span>
          )}
        </div>
      </Field>
    );

  return (
    <RecordForm
      submitLabel={existing ? "Save changes" : card ? "Add card" : "Add loan"}
      submit={() => {
        setShowErrors(true);
        if (!result.ok) {
          if (result.errors.amount) shake();
          return null;
        }
        return (saved) => onSubmit(result.debt, saved);
      }}
      remove={
        existing && onDelete
          ? {
              label: card ? "Delete card" : "Delete loan",
              title: `Delete ${existing.name}?`,
              description: `This removes it from ${removedFrom(synced)}. You can undo it for a few seconds afterwards.`,
              failed: DELETE_LOAN_FAILED,
              onDelete,
            }
          : undefined
      }
    >
      {!existing && (
        <Field id={id("type")} label="Type">
          <NativeSelect
            id={id("type")}
            value={values.type}
            onChange={(e) => update(withDebtType(values, e.target.value as DebtType))}
          >
            {DEBT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
      )}

      {text("name", "Name", { placeholder: NAME_EXAMPLE[values.type] })}
      {text("lender", card ? "Card company (optional)" : "Lender (optional)")}

      <MoneyField
        id={id("amount")}
        label={card ? "Balance today" : "Amount borrowed"}
        value={values.amount}
        error={errors.amount}
        shake={shakeProps}
        hint={
          values.statementPaymentCents && !card
            ? `Your statement shows ${formatCents(values.statementPaymentCents)} a payment. Fill in the APR and term and this is worked out from it; change it if you know the exact amount.`
            : card
              ? undefined
              : "What the loan started at, not what's left."
        }
        onChange={(v) => set("amount", v)}
      />

      <div className="grid grid-cols-2 gap-3">
        {text("apr", card ? "APR" : "APR (fixed)", {
          placeholder: "6.5",
          suffix: "%",
          inputMode: "decimal",
        })}
        {text("term", "Term", { suffix: "months", inputMode: "numeric" })}
        {card && text("paymentDay", "Payment day", { inputMode: "numeric" })}
      </div>
      {!card && (
        <p className="-mt-2 text-[13px] text-muted">
          Fixed-rate loans only. An adjustable rate would need new numbers each
          time it changes.
        </p>
      )}

      {card && (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">What you pay each month</p>
          <SegmentedControl
            label="What you pay each month"
            value={values.paymentKind}
            onChange={(v) => set("paymentKind", v)}
            options={[
              { value: "fixed", label: "A set amount" },
              { value: "minimum", label: "The minimum" },
            ]}
          />
          {values.paymentKind === "minimum" && (
            <p className="text-[13px] text-muted">
              Counted as $25, or 1% of the balance plus that month&apos;s
              interest, whichever is more.
            </p>
          )}
        </div>
      )}
      {fields.has("payment") && (
        <MoneyField
          id={id("payment")}
          label="Monthly payment"
          value={values.payment}
          error={errors.payment}
          onChange={(v) => set("payment", v)}
        />
      )}

      {!card && (
        <div className="grid grid-cols-2 gap-3">
          <Field id={id("startDate")} label="Loan started" error={errors.startDate}>
            <Input
              id={id("startDate")}
              type="date"
              min={EARLIEST_DATE}
              max={latestFormDate(today)}
              className="h-11 text-base"
              value={values.startDate}
              aria-invalid={!!errors.startDate}
              aria-describedby={describedBy(id("startDate"), { error: errors.startDate })}
              onChange={(e) => set("startDate", e.target.value)}
            />
          </Field>
          {text("paymentDay", "Payment day", { inputMode: "numeric" })}
        </div>
      )}
      {!card && (
        <p className="-mt-2 text-[13px] text-muted">
          The first payment is counted a month after the loan started.
        </p>
      )}

      {fields.has("escrow") && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <MoneyField
              id={id("escrow")}
              label="Escrow a month"
              value={values.escrow}
              error={errors.escrow}
              onChange={(v) => set("escrow", v)}
            />
            <MoneyField
              id={id("pmi")}
              label="PMI a month"
              value={values.pmi}
              error={errors.pmi}
              onChange={(v) => set("pmi", v)}
            />
          </div>
          <p className="-mt-2 text-[13px] text-muted">
            Optional. Taxes and insurance (escrow) and mortgage insurance (PMI)
            are part of the payment, but don&apos;t pay down the loan.
          </p>
        </>
      )}

      {/* What it comes to, once everything's filled in. */}
      <div aria-live="polite" className="min-h-10 border-t border-line pt-4 text-sm">
        {result.ok ? (
          <>
            <p className="font-semibold">{debtPreview(result.debt)}</p>
            <p className="mt-0.5 text-[13px] text-muted">{ESTIMATE_NOTE}</p>
          </>
        ) : (
          <p className="text-[13px] text-muted">
            The payment and payoff date show here once the fields are filled in.
          </p>
        )}
      </div>
    </RecordForm>
  );
}
