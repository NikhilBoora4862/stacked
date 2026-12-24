"use client";

import { LockIcon } from "lucide-react";
import { useState } from "react";
import { describedBy, Field } from "@/components/form-field";
import {
  SaveLabel,
  SaveProgressBar,
  useSaveProgress,
} from "@/components/save-progress";
import { KeptWhere } from "@/components/sync/kept-where";
import { useShake } from "@/components/use-shake";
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
import { cn } from "@/lib/utils";
import { EARLIEST_DATE, latestFormDate } from "@/lib/dates";
import { SAVE_FAILED } from "@/lib/messages";
import type { PayFrequency, PaySchedule } from "@/lib/types";

const TAKE_HOME_HINT =
  "What actually lands in your account, after taxes and deductions.";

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
  const progress = useSaveProgress();
  const { shake, shakeProps } = useShake();

  const result = validatePayScheduleForm(values, today);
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
    if (!result.ok) {
      // A bad amount: the field shakes once, beside its error text.
      if (result.errors.takeHome) shake();
      return;
    }
    setSaving(true);
    progress.begin();
    try {
      await savePaySchedule(result.schedule);
      await progress.saved();
      onSaved();
    } catch {
      setSaveError(SAVE_FAILED);
      progress.reset();
    } finally {
      setSaving(false);
    }
  }

  const nextPayDateHint = isPastPayDate(values.nextPayDate, today)
    ? "That date has passed. We'll count forward to your next payday."
    : undefined;

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="surface space-y-5 p-5 lg:p-[22px]"
    >
      <Field
        id="frequency"
        label="How often are you paid?"
        hint={frequencyHint}
      >
        <NativeSelect
          id="frequency"
          value={values.frequency}
          aria-describedby={describedBy("frequency", { hint: frequencyHint })}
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
        hint={nextPayDateHint}
      >
        <Input
          id="nextPayDate"
          type="date"
          min={EARLIEST_DATE}
          max={latestFormDate(today)}
          className="h-11 text-base"
          value={values.nextPayDate}
          aria-invalid={!!errors.nextPayDate}
          aria-describedby={describedBy("nextPayDate", {
            error: errors.nextPayDate,
            hint: nextPayDateHint,
          })}
          onChange={(e) => set("nextPayDate", e.target.value)}
        />
      </Field>

      <Field
        id="takeHome"
        label="Take-home pay per paycheck"
        error={errors.takeHome}
        hint={TAKE_HOME_HINT}
      >
        <div {...shakeProps} className={cn("relative", shakeProps.className)}>
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
            $
          </span>
          <Input
            id="takeHome"
            className="h-11 pl-6 text-base tabular-nums"
            inputMode="decimal"
            placeholder="0.00"
            value={values.takeHome}
            aria-invalid={!!errors.takeHome}
            aria-describedby={describedBy("takeHome", {
              error: errors.takeHome,
              hint: TAKE_HOME_HINT,
            })}
            onChange={(e) => set("takeHome", e.target.value)}
          />
        </div>
      </Field>

      <p className="flex items-start gap-2 rounded-lg bg-surface-2 px-4 py-3 text-[13px] text-muted">
        <LockIcon aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
        <KeptWhere what="Your pay info" />
      </p>

      {saveError && (
        <p role="alert" className="text-sm font-medium text-red">
          {saveError}
        </p>
      )}

      <SaveProgressBar phase={progress.phase} className="-mb-3" />
      <div className="flex gap-2">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="flex-1"
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          size="lg"
          className="flex-1"
          disabled={saving || progress.phase === "saved"}
        >
          <SaveLabel phase={progress.phase} label="Save pay schedule" />
        </Button>
      </div>
    </form>
  );
}
