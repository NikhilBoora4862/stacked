"use client";

import { useState, type ReactNode } from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import { describedBy, Field } from "@/components/form-field";
import {
  SaveLabel,
  SaveProgressBar,
  useSaveProgress,
} from "@/components/save-progress";
import { showToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useShake } from "@/components/use-shake";
import { EARLIEST_DATE } from "@/lib/dates";
import { formatCents, formatDueDate } from "@/lib/format";
import { SAVE_FAILED } from "@/lib/messages";
import { putSubscription } from "@/lib/repo";
import {
  defaultSubscriptionValues,
  subscriptionToFormValues,
  validatePriceChange,
  type SubscriptionFormValues,
} from "@/lib/subscription-form";
import { cyclePhrase, describePriceChange } from "@/lib/subscriptions";
import type { ISODate, Subscription } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  deleteSubscriptionWithUndo,
  logPriceChangeWithUndo,
  updateSubscriptionWithUndo,
} from "./subscription-actions";
import { SubscriptionForm } from "./subscription-form";

/**
 * Add a subscription, or edit one: the plan form's pattern (a card of
 * fields, a full-width save) in the same bottom sheet as Add plan.
 * `editing` null means Add. `trigger` (optional) makes its own open button.
 * `initialValues` fills in Add (Import a statement's Add to Subscriptions);
 * `onAdded` hears about the subscription once it's saved.
 */
export function SubscriptionSheet({
  open,
  onOpenChange,
  editing,
  today,
  trigger,
  initialValues,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Subscription | null;
  today: ISODate;
  trigger?: { className: string; "aria-label": string; children: ReactNode };
  initialValues?: SubscriptionFormValues;
  onAdded?: (sub: Subscription) => void;
}) {
  // A fresh form each time it opens (so it starts from the record), and the
  // same one kept while the sheet slides closed. The sheet loads on demand,
  // so it can mount already open (/subscriptions?add=1, or a tap before the
  // browser was idle): that's an opening too.
  const [session, setSession] = useState({ open, count: open ? 1 : 0, editing, initialValues });
  if (open !== session.open) {
    setSession(
      open
        ? { open, count: session.count + 1, editing, initialValues }
        : { ...session, open },
    );
  }
  const shown = open ? editing : session.editing;
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={shown ? `Edit ${shown.name}` : "Add a subscription"}
      trigger={trigger}
    >
      {session.count > 0 && (
        <SheetForm
          key={session.count}
          editing={shown}
          initialValues={session.initialValues}
          today={today}
          close={() => onOpenChange(false)}
          onAdded={onAdded}
        />
      )}
    </BottomSheet>
  );
}

function SheetForm({
  editing,
  initialValues,
  today,
  close,
  onAdded,
}: {
  editing: Subscription | null;
  initialValues?: SubscriptionFormValues;
  today: ISODate;
  close: () => void;
  onAdded?: (sub: Subscription) => void;
}) {
  const [meta] = useState(() =>
    editing
      ? { id: editing.id, createdAt: editing.createdAt }
      : { id: crypto.randomUUID(), createdAt: new Date().toISOString() },
  );
  return (
    <SubscriptionForm
      initialValues={
        editing
          ? subscriptionToFormValues(editing, today)
          : (initialValues ?? defaultSubscriptionValues(today))
      }
      meta={meta}
      existing={editing ?? undefined}
      today={today}
      submitLabel={editing ? "Save changes" : "Add subscription"}
      onSubmit={async (sub, { saved }) => {
        if (editing) await updateSubscriptionWithUndo(sub);
        else await putSubscription(sub);
        await saved();
        close();
        if (!editing) {
          showToast(`${sub.name} added`);
          onAdded?.(sub);
        }
      }}
      onDelete={
        editing
          ? async () => {
              await deleteSubscriptionWithUndo(editing.id);
              close();
            }
          : undefined
      }
    />
  );
}

/**
 * Log a price change: the new price and the day it started (today by
 * default). The old price stays in the history, and the change it makes a
 * year shows as you type.
 */
export function PriceChangeSheet({
  subscription,
  onOpenChange,
  today,
}: {
  subscription: Subscription | null;
  onOpenChange: (open: boolean) => void;
  today: ISODate;
}) {
  // Keep the last one while the sheet slides closed.
  const [shown, setShown] = useState(subscription);
  if (subscription && subscription !== shown) setShown(subscription);
  return (
    <BottomSheet
      open={subscription !== null}
      onOpenChange={onOpenChange}
      title="Log a price change"
    >
      {shown && (
        <PriceChangeForm
          key={shown.id}
          subscription={shown}
          today={today}
          close={() => onOpenChange(false)}
        />
      )}
    </BottomSheet>
  );
}

function PriceChangeForm({
  subscription: sub,
  today,
  close,
}: {
  subscription: Subscription;
  today: ISODate;
  close: () => void;
}) {
  const [price, setPrice] = useState("");
  const [date, setDate] = useState(today);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const progress = useSaveProgress();
  const { shake, shakeProps } = useShake();

  const result = validatePriceChange({ price, date }, sub, today);
  const errors = showErrors && !result.ok ? result.errors : {};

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
    try {
      await logPriceChangeWithUndo(sub.id, result.priceCents, result.date);
      await progress.saved();
      close();
    } catch {
      setError(SAVE_FAILED);
      progress.reset();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="surface space-y-5 p-5">
        <p className="text-sm text-muted">
          <span className="font-semibold text-ink">{sub.name}</span> is{" "}
          {formatCents(sub.priceCents)} {cyclePhrase(sub.cycle)} now.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field id="new-price" label="New price" error={errors.price}>
            <div {...shakeProps} className={cn("relative", shakeProps.className)}>
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
                $
              </span>
              <Input
                id="new-price"
                className="h-11 pl-6 text-base tabular-nums"
                inputMode="decimal"
                placeholder="0.00"
                value={price}
                aria-invalid={!!errors.price}
                aria-describedby={describedBy("new-price", { error: errors.price })}
                onChange={(e) => setPrice(e.target.value)}
              />
            </div>
          </Field>
          <Field id="price-date" label="Since" error={errors.date}>
            <Input
              id="price-date"
              type="date"
              min={EARLIEST_DATE}
              max={today}
              className="h-11 text-base"
              value={date}
              aria-invalid={!!errors.date}
              aria-describedby={describedBy("price-date", { error: errors.date })}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
        </div>
        {/* What it changes, once there's a valid new price. */}
        <p aria-live="polite" className="min-h-5 text-sm">
          {result.ok && (
            <span
              className={
                result.change.perYearCents > 0 ? "font-semibold text-amber-text" : "font-semibold"
              }
            >
              {describePriceChange(result.change)}, from{" "}
              {formatDueDate(result.date, today)}
            </span>
          )}
        </p>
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
          <SaveLabel phase={progress.phase} label="Log new price" />
        </Button>
      </div>
    </form>
  );
}
