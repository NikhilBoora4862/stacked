"use client";

import { useId, useState } from "react";
import { describedBy, Field } from "@/components/form-field";
import { HoldToDelete } from "@/components/hold-to-delete";
import { ConfirmDialog } from "@/components/plans/confirm-dialog";
import {
  SaveLabel,
  SaveProgressBar,
  useSaveProgress,
} from "@/components/save-progress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useShake } from "@/components/use-shake";
import { useSyncsHere } from "@/components/sync/sync-store";
import { EARLIEST_DATE, latestFormDate } from "@/lib/dates";
import { DELETE_SUBSCRIPTION_FAILED, removedFrom, SAVE_FAILED } from "@/lib/messages";
import {
  validateSubscriptionForm,
  type SubscriptionFormField,
  type SubscriptionFormValues,
} from "@/lib/subscription-form";
import {
  BILLING_CYCLES,
  SUBSCRIPTION_CATEGORIES,
  SUBSCRIPTION_STATUSES,
} from "@/lib/subscriptions";
import type {
  BillingCycle,
  ISODate,
  Subscription,
  SubscriptionCategory,
  SubscriptionStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Add or edit a subscription, in the same shape as the plan form: one card
 * of fields, then a full-width save with the thin progress bar. Editing
 * adds Hold to delete at the foot.
 */
export function SubscriptionForm({
  initialValues,
  meta,
  existing,
  today,
  submitLabel,
  onSubmit,
  onDelete,
}: {
  initialValues: SubscriptionFormValues;
  meta: { id: string; createdAt: string };
  /** The subscription being edited, if any. */
  existing?: Subscription;
  today: ISODate;
  submitLabel: string;
  /** Saves it; call `saved()` once it's written, then close. */
  onSubmit: (sub: Subscription, done: { saved: () => Promise<void> }) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const synced = useSyncsHere();
  const [values, setValues] = useState(initialValues);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const progress = useSaveProgress();
  const { shake, shakeProps } = useShake();

  const result = validateSubscriptionForm(values, meta, today, existing);
  const errors = showErrors && !result.ok ? result.errors : {};
  const set = <K extends SubscriptionFormField>(field: K, value: SubscriptionFormValues[K]) =>
    setValues((v) => ({ ...v, [field]: value }));
  // Its own ids: a page you've left can still have one of these open.
  const form = useId();
  const id = (field: string) => `${form}-${field}`;
  const trial = values.isTrial;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setShowErrors(true);
    setError(null);
    if (!result.ok) {
      if (result.errors.price) shake();
      return;
    }
    setSaving(true);
    progress.begin();
    let saved = false;
    try {
      await onSubmit(result.subscription, {
        saved: () => {
          saved = true;
          return progress.saved();
        },
      });
    } catch {
      setError(SAVE_FAILED);
    } finally {
      setSaving(false);
      if (!saved) progress.reset();
    }
  }

  async function handleDelete() {
    setConfirmDelete(false);
    try {
      await onDelete?.();
    } catch {
      setError(DELETE_SUBSCRIPTION_FAILED);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="surface space-y-5 p-5">
        <Field id={id("name")} label="Name" error={errors.name}>
          <Input
            id={id("name")}
            className="h-11 text-base"
            placeholder="e.g. Netflix"
            autoComplete="off"
            value={values.name}
            aria-invalid={!!errors.name}
            aria-describedby={describedBy(id("name"), { error: errors.name })}
            onChange={(e) => set("name", e.target.value)}
          />
        </Field>

        <div className="flex min-h-11 items-center justify-between gap-4">
          <Label htmlFor={id("isTrial")} className="text-[15px] font-medium">
            Free trial
          </Label>
          <Switch
            id={id("isTrial")}
            // A 46px-tall hit area on phones (the switch is 18px).
            className="after:-inset-y-3.5"
            checked={trial}
            onCheckedChange={(checked) => set("isTrial", checked)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field
            id={id("price")}
            label={trial ? "Price after the trial" : "Price"}
            error={errors.price}
          >
            <div {...shakeProps} className={cn("relative", shakeProps.className)}>
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
                $
              </span>
              <Input
                id={id("price")}
                className="h-11 pl-6 text-base tabular-nums"
                inputMode="decimal"
                placeholder="0.00"
                value={values.price}
                aria-invalid={!!errors.price}
                aria-describedby={describedBy(id("price"), { error: errors.price })}
                onChange={(e) => set("price", e.target.value)}
              />
            </div>
          </Field>

          <Field id={id("cycle")} label="Billed">
            <NativeSelect
              id={id("cycle")}
              value={values.cycle}
              onChange={(e) => set("cycle", e.target.value as BillingCycle)}
            >
              {BILLING_CYCLES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
        {existing && (
          <p className="-mt-2 text-[13px] text-muted">
            Fixing a typo? Change the price here. If the price itself changed,
            use Log price change so the old one is kept.
          </p>
        )}

        {trial ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field id={id("trialEndsOn")} label="Trial ends" error={errors.trialEndsOn}>
                <Input
                  id={id("trialEndsOn")}
                  type="date"
                  min={EARLIEST_DATE}
                  max={latestFormDate(today)}
                  className="h-11 text-base"
                  value={values.trialEndsOn}
                  aria-invalid={!!errors.trialEndsOn}
                  aria-describedby={describedBy(id("trialEndsOn"), {
                    error: errors.trialEndsOn,
                    hint: true,
                  })}
                  onChange={(e) => set("trialEndsOn", e.target.value)}
                />
              </Field>
            </div>
            <p id={`${id("trialEndsOn")}-hint`} className="-mt-2 text-[13px] text-muted">
              Nothing is charged until then. The first charge, at the price
              after the trial, is the day it ends.
            </p>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field id={id("status")} label="Status">
              <NativeSelect
                id={id("status")}
                value={values.status}
                onChange={(e) => set("status", e.target.value as SubscriptionStatus)}
              >
                {SUBSCRIPTION_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </NativeSelect>
            </Field>

            {values.status !== "cancelled" && (
              <Field id={id("nextRenewal")} label="Next renewal" error={errors.nextRenewal}>
                <Input
                  id={id("nextRenewal")}
                  type="date"
                  min={EARLIEST_DATE}
                  max={latestFormDate(today)}
                  className="h-11 text-base"
                  value={values.nextRenewal}
                  aria-invalid={!!errors.nextRenewal}
                  aria-describedby={describedBy(id("nextRenewal"), { error: errors.nextRenewal })}
                  onChange={(e) => set("nextRenewal", e.target.value)}
                />
              </Field>
            )}
          </div>
        )}

        <Field id={id("category")} label="Category">
          <NativeSelect
            id={id("category")}
            value={values.category}
            onChange={(e) => set("category", e.target.value as SubscriptionCategory)}
          >
            {SUBSCRIPTION_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </NativeSelect>
        </Field>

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

      {error && (
        <p role="alert" className="text-sm font-medium text-red">
          {error}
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

      {existing && onDelete && (
        <div className="flex justify-center">
          <HoldToDelete
            label="Delete subscription"
            onHeld={handleDelete}
            onConfirmRequest={() => setConfirmDelete(true)}
          />
          <ConfirmDialog
            open={confirmDelete}
            onOpenChange={setConfirmDelete}
            title={`Delete ${existing.name}?`}
            description={`This removes it and its price history from ${removedFrom(synced)}. You can undo it for a few seconds afterwards.`}
            confirmLabel="Delete subscription"
            onConfirm={handleDelete}
          />
        </div>
      )}
    </form>
  );
}
