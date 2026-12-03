"use client";

import { useEffect, useId, useState } from "react";
import { CrossFade } from "@/components/cross-fade";
import { DrawCheck, PaidOffMark } from "@/components/draw-check";
import { applyExtraWithUndo } from "@/components/plan-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCountUp } from "@/components/use-count-up";
import { useJustBecame } from "@/components/use-just-became";
import { useShake } from "@/components/use-shake";
import {
  extraChips,
  previewExtra,
  remainingCents,
  validateExtra,
  type PreviewRow,
} from "@/lib/extra-payment";
import { formatCents, formatDueDate } from "@/lib/format";
import { SAVE_FAILED } from "@/lib/messages";
import { centsToDollarInput, parseDollarsToCents } from "@/lib/plan-form";
import type { Payment } from "@/lib/types";
import { cn } from "@/lib/utils";

export const EXTRA_NOTE =
  "Extra money reduces the last payments first. Your provider's app shows how it applied.";

/**
 * Pay extra toward a plan, or pay it off. Typing an amount (or tapping a
 * chip) opens a live preview: the remaining payments' bars shrink, last
 * payment first; a payment brought to $0 fades with a strikethrough and its
 * timeline dot fills with a check; the summary numbers ease to their new
 * values. Apply saves it with an Undo toast and closes the preview. Motion
 * only follows typing, Apply or Undo; nothing moves when the page opens.
 */
export function ExtraPayment({
  planId,
  payments,
  today,
}: {
  planId: string;
  payments: Payment[];
  today: string;
}) {
  const id = useId();
  const remaining = remainingCents(payments);
  const paidOff = remaining === 0;
  const justPaidOff = useJustBecame(paidOff);
  const [text, setText] = useState("");
  const [showError, setShowError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const { shake, shakeProps } = useShake();

  // Opened from a payment's options ("#extra-payment"): the plan loads after
  // the page does, so bring the panel into view and focus the amount here.
  useEffect(() => {
    if (window.location.hash !== "#extra-payment") return;
    const input = document.getElementById(`${id}-amount`);
    input?.scrollIntoView({ block: "center" });
    input?.focus({ preventScroll: true });
  }, [id]);

  if (paidOff) {
    return (
      <section
        aria-labelledby={`${id}-title`}
        className="surface flex items-center gap-4 p-5 lg:p-[22px]"
      >
        <PaidOffMark animate={justPaidOff} />
        <div>
          <h2 id={`${id}-title`} className="text-[17px] font-bold text-paid">
            Paid off
          </h2>
          <p className="text-sm text-muted">Nothing left to pay on this plan.</p>
        </div>
      </section>
    );
  }

  const cents = text.trim() === "" ? null : parseDollarsToCents(text);
  const check = validateExtra(cents, remaining);
  const error = showError && !check.ok ? check.message : null;
  const open = cents !== null && cents > 0;
  const preview = previewExtra(payments, open ? cents : 0);
  const chips = extraChips(remaining);

  async function apply() {
    setShowError(true);
    setSaveError(false);
    if (!check.ok) {
      shake();
      return;
    }
    setSaving(true);
    try {
      await applyExtraWithUndo(planId, payments, check.cents, today);
      setText("");
      setShowError(false);
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      id="extra-payment"
      aria-labelledby={`${id}-title`}
      className="surface scroll-mt-20 p-5 lg:p-[22px]"
    >
      <h2 id={`${id}-title`} className="text-[17px] font-bold">
        Extra payment
      </h2>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
        className="mt-3"
      >
        <label htmlFor={`${id}-amount`} className="text-sm font-medium">
          Amount
        </label>
        <div {...shakeProps} className={cn("relative mt-1.5", shakeProps.className)}>
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
            $
          </span>
          <Input
            id={`${id}-amount`}
            className="h-11 pl-6 text-base tabular-nums"
            inputMode="decimal"
            placeholder="0.00"
            autoComplete="off"
            value={text}
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(e) => {
              setText(e.target.value);
              setSaveError(false);
            }}
          />
        </div>
        {error && (
          <p id={`${id}-error`} role="alert" className="mt-1.5 text-[13px] font-medium text-red">
            {error}
          </p>
        )}

        {/* Wrapping chips, each at least 44px, for one-handed use. */}
        <div role="group" aria-label="Quick amounts" className="mt-3 flex flex-wrap gap-2">
          {chips.map((chip) => {
            const on = cents === chip.cents;
            return (
              <button
                key={chip.label}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setText(centsToDollarInput(chip.cents));
                  setShowError(false);
                }}
                className={cn(
                  "h-11 min-w-11 rounded-lg border px-3.5 text-sm font-semibold tabular-nums transition-colors duration-(--motion-fast) ease-motion",
                  on
                    ? "border-amber bg-amber-bg text-amber-text"
                    : "border-line-2 bg-surface hover:bg-surface-2",
                )}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* The preview opens and closes by row height (0fr ↔ 1fr), never a
            measured height. Closed, it's inert: nothing in it gets focus. */}
        <div
          className={cn(
            "grid transition-[grid-template-rows,opacity] duration-(--motion-base) ease-motion",
            open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
          )}
          inert={!open}
          data-testid="extra-preview"
        >
          <div className="min-h-0 overflow-hidden">
            <Preview rows={preview.rows} today={today} />
            <Summary preview={preview} today={today} />
          </div>
        </div>

        {saveError && (
          <p role="alert" className="mt-3 text-sm font-medium text-red">
            {SAVE_FAILED}
          </p>
        )}

        <Button type="submit" size="lg" className="mt-4 w-full" disabled={saving}>
          {saving
            ? "Saving…"
            : check.ok && check.payoff
              ? `Pay off ${formatCents(remaining)}`
              : "Apply extra payment"}
        </Button>
        <p className="mt-3 text-[13px] text-muted">{EXTRA_NOTE}</p>
      </form>
    </section>
  );
}

/** The remaining payments: bars, amounts, and a timeline of dots. */
function Preview({ rows, today }: { rows: PreviewRow[]; today: string }) {
  return (
    <div className="mt-4 border-t border-line pt-4">
      {/* One dot per remaining payment; it fills with a check once covered.
          Text below says the same, so the dots are decoration. */}
      <ol aria-hidden className="mb-3 flex flex-wrap items-center gap-1.5">
        {rows.map((row, i) => (
          <li
            key={row.index}
            className="relative grid size-5 place-items-center rounded-full border border-line-2"
          >
            <span
              className={cn(
                "absolute inset-[-1px] rounded-full bg-paid transition-[scale,opacity] duration-(--motion-base) ease-motion",
                row.covered ? "scale-100 opacity-100" : "scale-50 opacity-0",
              )}
              style={{ transitionDelay: stagger(rows.length, i) }}
            />
            {row.covered && (
              <DrawCheck className="relative size-3 text-on-paid" strokeWidth={3} />
            )}
          </li>
        ))}
      </ol>
      {/* One grid for every row (each row a subgrid), so the date column is
          exactly as wide as the longest date shown, and dates never wrap. */}
      <ul className="grid grid-cols-[max-content_minmax(0,1fr)_auto] gap-x-3 gap-y-2">
        {rows.map((row, i) => (
          <li
            key={row.index}
            className={cn(
              "col-span-3 grid grid-cols-subgrid items-center text-[13px] transition-opacity duration-(--motion-base) ease-motion",
              row.covered && "opacity-55",
            )}
            style={{ transitionDelay: stagger(rows.length, i) }}
          >
            <span className="whitespace-nowrap text-muted tabular-nums">
              {formatDueDate(row.dueDate, today)}
            </span>
            <span className="h-2 overflow-hidden rounded-full bg-surface-2">
              <span
                className="block h-full origin-left rounded-full bg-amber transition-[scale] duration-(--motion-base) ease-motion"
                style={{
                  scale: `${row.beforeCents ? row.afterCents / row.beforeCents : 0} 1`,
                  transitionDelay: stagger(rows.length, i),
                }}
              />
            </span>
            <span className="flex items-center justify-end gap-1.5 font-semibold whitespace-nowrap tabular-nums">
              {row.covered && (
                <span className="font-medium text-muted">Covered</span>
              )}
              <span className="relative">
                {formatCents(row.afterCents === 0 ? row.beforeCents : row.afterCents)}
                {/* The strikethrough draws across a covered payment. */}
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-1/2 right-0 left-0 h-px origin-left bg-current transition-[scale] duration-(--motion-base) ease-motion",
                    row.covered ? "scale-x-100" : "scale-x-0",
                  )}
                  style={{ transitionDelay: stagger(rows.length, i) }}
                />
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Last payment first: the last row moves at once, each earlier one a
 * --motion-stagger-tight step later.
 */
function stagger(count: number, i: number): string {
  return `calc(var(--motion-stagger-tight) * ${count - 1 - i})`;
}

function Summary({
  preview,
  today,
}: {
  preview: ReturnType<typeof previewExtra>;
  today: string;
}) {
  const left = useCountUp(preview.leftAfterCents, undefined, "medium");
  const count = useCountUp(preview.paymentsLeft, undefined, "medium");
  const last = useCountUp(preview.lastPayment?.amountCents ?? 0, undefined, "medium");
  const finishes = preview.finishes ? formatDueDate(preview.finishes, today) : "Paid off";
  return (
    <>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4 text-[13px]">
        <SummaryItem
          label="Left after this"
          shown={formatCents(left)}
          final={formatCents(preview.leftAfterCents)}
        />
        <SummaryItem
          label="Payments left"
          shown={String(count)}
          final={String(preview.paymentsLeft)}
        />
        <SummaryItem
          label="Last payment"
          shown={preview.lastPayment ? formatCents(last) : "None"}
          final={preview.lastPayment ? formatCents(preview.lastPayment.amountCents) : "None"}
        />
        <div>
          <dt className="text-muted">Finishes</dt>
          <dd className="text-[15px] font-semibold whitespace-nowrap tabular-nums">
            <CrossFade value={finishes}>{finishes}</CrossFade>
          </dd>
        </div>
      </dl>
      {/* The final numbers, for screen readers (the eased ones are hidden). */}
      <p className="sr-only" aria-live="polite">
        {`After this: ${formatCents(preview.leftAfterCents)} left, ${preview.paymentsLeft} ${
          preview.paymentsLeft === 1 ? "payment" : "payments"
        }${preview.finishes ? `, finishing ${finishes}` : ", paid off"}.`}
      </p>
    </>
  );
}

/** `shown` eases toward `final`; screen readers only ever get `final`. */
function SummaryItem({
  label,
  shown,
  final,
}: {
  label: string;
  shown: string;
  final: string;
}) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="text-[15px] font-semibold tabular-nums">
        <span className="sr-only">{final}</span>
        <span aria-hidden>{shown}</span>
      </dd>
    </div>
  );
}
