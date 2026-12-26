"use client";

import { useId, useState } from "react";
import { Disclosure } from "@/components/disclosure";
import { describedBy, Field } from "@/components/form-field";
import {
  SaveLabel,
  SaveProgressBar,
  useSaveProgress,
} from "@/components/save-progress";
import { useShake } from "@/components/use-shake";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  applyPlanType,
  applyProviderPreset,
  hasMoreDetails,
  MONTHLY_MAX_INSTALLMENTS,
  MONTHLY_MIN_INSTALLMENTS,
  moreDetailsSummary,
  PLAN_TYPE_DEFAULTS,
  PLAN_TYPES,
  PROVIDERS,
  validatePlanForm,
  type PlanFormField,
  type PlanFormValues,
} from "@/lib/plan-form";
import { EARLIEST_DATE, latestFormDate } from "@/lib/dates";
import { SAVE_FAILED } from "@/lib/messages";
import { todayISO } from "@/lib/format";
import type { Plan, PlanType, Provider } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SchedulePreview } from "./schedule-preview";
import { StoreField } from "./store-field";

const installmentHint = `${MONTHLY_MIN_INSTALLMENTS}–${MONTHLY_MAX_INSTALLMENTS} months`;

export function PlanForm({
  initialValues,
  meta,
  submitLabel,
  onSubmit,
}: {
  initialValues: PlanFormValues;
  /** id/createdAt for the plan being built. */
  meta: { id: string; createdAt: string };
  submitLabel: string;
  /**
   * Saves `plan`. Call `saved()` once it's written (it waits out the short
   * "Saved" moment), then navigate. Return without calling it if nothing
   * was saved yet (a confirm step).
   */
  onSubmit: (plan: Plan, done: { saved: () => Promise<void> }) => Promise<void>;
}) {
  // Its own ids: there can be two plan forms in the document, this one and one
  // on a page you've left, and a label finds the first field with its id.
  const form = useId();
  const id = (field: PlanFormField) => `${form}-${field}`;
  const [values, setValues] = useState(initialValues);
  const [moreOpen, setMoreOpen] = useState(() => hasMoreDetails(initialValues));
  const [today] = useState(() => todayISO());
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const progress = useSaveProgress();
  const { shake, shakeProps } = useShake();

  const result = validatePlanForm(values, meta, today);
  const errors = showErrors && !result.ok ? result.errors : {};
  const countLocked = PLAN_TYPE_DEFAULTS[values.planType].countLocked;

  const set = <K extends PlanFormField>(field: K, value: PlanFormValues[K]) =>
    setValues((v) => ({ ...v, [field]: value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setShowErrors(true);
    setSaveError(null);
    if (!result.ok) {
      // A bad amount: the field shakes once, beside its error text.
      if (result.errors.amount) shake();
      // An error behind "More details" opens it, so it's seen.
      if (result.errors.notes) setMoreOpen(true);
      return;
    }
    setSaving(true);
    progress.begin();
    let saved = false;
    try {
      await onSubmit(result.plan, {
        saved: () => {
          saved = true;
          return progress.saved();
        },
      });
    } catch {
      setSaveError(SAVE_FAILED);
    } finally {
      setSaving(false);
      if (!saved) progress.reset();
    }
  }

  return (
    // Phone and tablet: one column, with the schedule preview just above the
    // save button. Laptop and up: fields on the left (kept to a readable
    // width), the schedule in a sticky column on the right.
    <form
      onSubmit={handleSubmit}
      noValidate
      className="mx-auto grid max-w-xl gap-5 lg:max-w-5xl lg:grid-cols-2 lg:items-start lg:gap-x-12"
    >
      <div className="surface space-y-5 p-5 lg:col-start-1 lg:p-[22px]">
        <Field id={id("provider")} label="Provider">
          <NativeSelect
            id={id("provider")}
            value={values.provider}
            onChange={(e) =>
              setValues((v) => applyProviderPreset(v, e.target.value as Provider))
            }
          >
            {PROVIDERS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </NativeSelect>
        </Field>

        <Field id={id("merchant")} label="Store" error={errors.merchant}>
          <StoreField
            id={id("merchant")}
            value={values.merchant}
            invalid={!!errors.merchant}
            describedBy={describedBy(id("merchant"), { error: errors.merchant })}
            onChange={(merchant) => set("merchant", merchant)}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field id={id("amount")} label="Purchase total" error={errors.amount}>
            <div {...shakeProps} className={cn("relative", shakeProps.className)}>
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
                $
              </span>
              <Input
                id={id("amount")}
                className="h-11 pl-6 text-base tabular-nums"
                inputMode="decimal"
                placeholder="0.00"
                value={values.amount}
                aria-invalid={!!errors.amount}
                aria-describedby={describedBy(id("amount"), { error: errors.amount })}
                onChange={(e) => set("amount", e.target.value)}
              />
            </div>
          </Field>

          <Field id={id("startDate")} label="Purchase date" error={errors.startDate}>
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
        </div>

        {values.planType === "monthly" && (
          <div className="grid grid-cols-2 gap-3">
            <Field
              id={id("installmentCount")}
              label="Months"
              error={errors.installmentCount}
              hint={installmentHint}
            >
              <Input
                id={id("installmentCount")}
                className="h-11 text-base tabular-nums"
                inputMode="numeric"
                disabled={countLocked}
                value={values.installmentCount}
                aria-invalid={!!errors.installmentCount}
                aria-describedby={describedBy(id("installmentCount"), {
                  error: errors.installmentCount,
                  hint: installmentHint,
                })}
                onChange={(e) => set("installmentCount", e.target.value)}
              />
            </Field>

            <Field id={id("apr")} label="APR %" error={errors.apr}>
              <Input
                id={id("apr")}
                className="h-11 text-base tabular-nums"
                inputMode="decimal"
                placeholder="0"
                value={values.apr}
                aria-invalid={!!errors.apr}
                aria-describedby={describedBy(id("apr"), { error: errors.apr })}
                onChange={(e) => set("apr", e.target.value)}
              />
            </Field>
          </div>
        )}

        {/* Secondary fields: the provider's preset fills the plan type and
            the first-payment switch, so they wait behind "More details"
            unless this plan differs from its preset, has a note, or has an
            error in here. */}
        <Disclosure
          open={moreOpen}
          onOpenChange={setMoreOpen}
          buttonClassName="-my-2"
          label={(open) => (
            <span className="min-w-0">
              {open ? "Fewer details" : "More details"}
              {!open && (
                <span className="block truncate text-[13px] font-medium text-muted">
                  {moreDetailsSummary(values)}
                </span>
              )}
            </span>
          )}
        >
          <div className="space-y-5 pt-4">
            <Field id={id("planType")} label="Plan type">
              <NativeSelect
                id={id("planType")}
                value={values.planType}
                onChange={(e) =>
                  setValues((v) => applyPlanType(v, e.target.value as PlanType))
                }
              >
                {PLAN_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            {values.planType === "pay_in_4" && (
              <div className="flex min-h-11 items-center justify-between gap-4">
                <Label htmlFor={id("firstPaymentAtPurchase")} className="text-[15px] font-medium">
                  First payment at checkout
                </Label>
                <Switch
                  id={id("firstPaymentAtPurchase")}
                  // A 46px-tall hit area on phones (the switch is 18px).
                  className="after:-inset-y-3.5"
                  checked={values.firstPaymentAtPurchase}
                  onCheckedChange={(checked) => set("firstPaymentAtPurchase", checked)}
                />
              </div>
            )}
            <Field id={id("notes")} label="Notes (optional)" error={errors.notes}>
              <Textarea
                id={id("notes")}
                className="text-base"
                rows={2}
                value={values.notes}
                aria-invalid={!!errors.notes}
                aria-describedby={describedBy(id("notes"), { error: errors.notes })}
                onChange={(e) => set("notes", e.target.value)}
              />
            </Field>
          </div>
        </Disclosure>
      </div>

      <div
        className={cn(
          "lg:sticky lg:top-10 lg:col-start-2 lg:row-span-2 lg:row-start-1",
          // Nothing to show yet on phone and tablet: no empty grid row.
          !result.ok && "hidden lg:block",
        )}
      >
        <h2 className="mb-3 hidden text-[17px] font-bold lg:block">
          Payment schedule
        </h2>
        {result.ok ? (
          <SchedulePreview plan={result.plan} />
        ) : (
          <p className="surface hidden p-5 text-sm text-muted lg:block">
            Fill in the store and purchase total to see every payment here.
          </p>
        )}
      </div>

      <div className="space-y-5 lg:col-start-1">
        {saveError && (
          <p role="alert" className="text-sm font-medium text-red">
            {saveError}
          </p>
        )}

        <div>
          <SaveProgressBar phase={progress.phase} className="mb-2" />
          <Button
            type="submit"
            disabled={saving || progress.phase === "saved"}
            size="lg"
            className="w-full"
          >
            <SaveLabel phase={progress.phase} label={submitLabel} />
          </Button>
        </div>
      </div>
    </form>
  );
}
