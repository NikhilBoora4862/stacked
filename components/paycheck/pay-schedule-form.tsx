"use client";

import { LockIcon } from "lucide-react";
import { useState } from "react";
import { Field } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  EMPTY_PAY_SCHEDULE_FORM,
  isPastPayDate,
  PAY_FREQUENCIES,
  payScheduleToFormValues,
  validatePayScheduleForm,
  type PayScheduleFormField,
  type PayScheduleFormValues,
} from "@/lib/pay-schedule-form";
import { savePaySchedule } from "@/lib/repo";
import type { PayFrequency, PaySchedule } from "@/lib/types";

export function PayScheduleForm({
  initial,
  today,
  onSaved,
  onCancel,
}: {
  initial: PaySchedule | null;
  today: string;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState<PayScheduleFormValues>(() =>
    initial ? payScheduleToFormValues(initial) : EMPTY_PAY_SCHEDULE_FORM,
  );
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const result = validatePayScheduleForm(values);
  const errors = showErrors && !result.ok ? result.errors : {};
  const frequencyHint = PAY_FREQUENCIES.find(
    (f) => f.value === values.frequency,
  )?.hint;

  const set = <K extends PayScheduleFormField>(
    field: K,
    value: PayScheduleFormValues[K],
  ) => setValues((v) => ({ ...v, [field]: value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setShowErrors(true);
    setSaveError(null);
    if (!result.ok) return;
    setSaving(true);
    try {
      await savePaySchedule(result.schedule);
      onSaved();
    } catch {
      setSaveError(
        "Couldn't save. Your browser may be blocking storage (private browsing?).",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <Field
        id="frequency"
        label="How often are you paid?"
        hint={frequencyHint}
      >
        <NativeSelect
          id="frequency"
          value={values.frequency}
          onChange={(e) => set("frequency", e.target.value as PayFrequency)}
        >
          {PAY_FREQUENCIES.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </NativeSelect>
      </Field>

      <Field
        id="nextPayDate"
        label="Next payday"
        error={errors.nextPayDate}
        hint={
          isPastPayDate(values.nextPayDate, today)
            ? "That date has passed. We'll count forward to your next payday."
            : undefined
        }
      >
        <Input
          id="nextPayDate"
          type="date"
          className="h-11 text-base"
          value={values.nextPayDate}
          aria-invalid={!!errors.nextPayDate}
          aria-describedby={
            errors.nextPayDate ? "nextPayDate-error" : undefined
          }
          onChange={(e) => set("nextPayDate", e.target.value)}
        />
      </Field>

      <Field
        id="takeHome"
        label="Take-home pay per paycheck"
        error={errors.takeHome}
        hint="What actually lands in your account, after taxes and deductions."
      >
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">
            $
          </span>
          <Input
            id="takeHome"
            className="h-11 pl-6 text-base tabular-nums"
            inputMode="decimal"
            placeholder="0.00"
            value={values.takeHome}
            aria-invalid={!!errors.takeHome}
            aria-describedby={errors.takeHome ? "takeHome-error" : undefined}
            onChange={(e) => set("takeHome", e.target.value)}
          />
        </div>
      </Field>

      <p className="flex items-start gap-2 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
        <LockIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        Your pay info stays on this device. It&apos;s never uploaded.
      </p>

      {saveError && (
        <p role="alert" className="text-sm text-destructive">
          {saveError}
        </p>
      )}

      <div className="flex gap-2">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            className="h-11 flex-1 text-base"
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          className="h-11 flex-1 text-base"
          disabled={saving}
        >
          {saving ? "Saving…" : "Save pay schedule"}
        </Button>
      </div>
    </form>
  );
}
