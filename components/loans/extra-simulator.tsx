"use client";

import { useId, useState } from "react";
import { describedBy, Field } from "@/components/form-field";
import { MoneyField } from "@/components/money-field";
import { RowButton } from "@/components/row-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useShake } from "@/components/use-shake";
import { latestFormDate } from "@/lib/dates";
import { debtExtras } from "@/lib/debts";
import { currentExtra, shortDollars, simulateExtra } from "@/lib/extra-simulator";
import { formatCents, formatDueDate, formatMonthYear } from "@/lib/format";
import { SAVE_FAILED } from "@/lib/messages";
import { centsToDollarInput } from "@/lib/plan-form";
import type { Debt, ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Fact } from "./debt-card";
import { EstimateNote } from "./estimate-note";
import { saveExtrasWithUndo } from "./loan-actions";

const CHIPS = [25_00, 50_00, 100_00, 250_00];

/**
 * What paying more would change, worked out as you type. Nothing is saved
 * until Save this extra payment.
 */
export function ExtraSimulator({ debt, today }: { debt: Debt; today: ISODate }) {
  const id = useId();
  const saved = currentExtra(debt, today);
  const [monthly, setMonthly] = useState(saved > 0 ? centsToDollarInput(saved) : "");
  const [lump, setLump] = useState("");
  const [lumpDate, setLumpDate] = useState(today);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { shake, shakeProps } = useShake();

  // Undo (or another tab) changed the saved extra: show what's saved now.
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) {
    setSeen(saved);
    setMonthly(saved > 0 ? centsToDollarInput(saved) : "");
  }

  const result = simulateExtra(debt, { monthly, lump, lumpDate }, today);
  const errors = result.ok ? {} : result.errors;
  const sim = result.ok ? result.simulation : null;
  const chosen = CHIPS.find((c) => shortDollars(c) === `$${monthly.trim().replace(/\.00$/, "")}`);
  const upcoming = debt.lumpSums
    .map((l, index) => ({ ...l, index }))
    .filter((l) => l.date >= today)
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  async function run(action: () => Promise<void>) {
    setSaving(true);
    setError(null);
    try {
      await action();
    } catch {
      setError(SAVE_FAILED);
    } finally {
      setSaving(false);
    }
  }

  function save() {
    if (!sim) return shake();
    return run(async () => {
      await saveExtrasWithUndo(debt.id, sim.extras, `Extra payment saved for ${debt.name}`);
      setLump("");
    });
  }

  return (
    <section aria-labelledby={`${id}-title`} className="surface p-5 lg:p-[22px]">
      <h2 id={`${id}-title`} className="text-[17px] font-bold">
        Pay a little extra
      </h2>
      <p className="mt-0.5 text-[13px] text-muted">
        Try an amount. Nothing is saved until you save it.
      </p>

      <form
        noValidate
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="space-y-4">
          <MoneyField
            id={`${id}-monthly`}
            label="Extra each month"
            value={monthly}
            error={errors.monthly}
            shake={shakeProps}
            placeholder="0"
            onChange={setMonthly}
          />
          <div role="group" aria-label="Quick amounts" className="flex flex-wrap gap-2">
            {CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={chosen === c}
                onClick={() => setMonthly(centsToDollarInput(c))}
                className={cn(
                  "press h-11 min-w-11 rounded-lg border px-3.5 text-sm font-semibold tabular-nums",
                  chosen === c
                    ? "border-amber bg-amber-bg text-amber-text-strong"
                    : "border-line-2 bg-surface hover:bg-surface-2",
                )}
              >
                {shortDollars(c)}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <MoneyField
              id={`${id}-lump`}
              label="One-time payment"
              value={lump}
              error={errors.lump}
              placeholder="0"
              onChange={setLump}
            />
            <Field id={`${id}-date`} label="On" error={errors.lumpDate}>
              <Input
                id={`${id}-date`}
                type="date"
                min={today}
                max={latestFormDate(today)}
                className="h-11 text-base"
                value={lumpDate}
                aria-invalid={!!errors.lumpDate}
                aria-describedby={describedBy(`${id}-date`, { error: errors.lumpDate })}
                onChange={(e) => setLumpDate(e.target.value)}
              />
            </Field>
          </div>
        </div>

        <div className="mt-5 border-t border-line pt-4">
          <p aria-live="polite" className="min-h-11 text-[15px] font-semibold">
            {sim?.sentence ?? "Type an amount to see the new payoff date."}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 text-[13px] sm:grid-cols-3">
            <Fact
              label="Payoff date"
              value={sim?.after.payoffDate ? formatMonthYear(sim.after.payoffDate) : "Not at this payment"}
            />
            <Fact
              label="Months saved"
              value={sim?.effect.monthsSaved == null ? "None yet" : String(sim.effect.monthsSaved)}
            />
            <Fact
              label="Interest saved"
              value={
                sim?.effect.interestSavedCents == null
                  ? "None yet"
                  : formatCents(sim.effect.interestSavedCents)
              }
            />
          </dl>
          <EstimateNote className="mt-3" />
        </div>

        {error && (
          <p role="alert" className="mt-3 text-sm font-medium text-red">
            {error}
          </p>
        )}
        <Button
          type="submit"
          size="lg"
          className="mt-4 w-full"
          disabled={saving || (sim !== null && !sim.changed)}
        >
          {saved > 0 && monthly.trim() === "" && lump.trim() === ""
            ? "Stop the monthly extra"
            : "Save this extra payment"}
        </Button>
      </form>

      {upcoming.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="text-sm font-semibold">Saved one-time payments</h3>
          <ul className="mt-1">
            {upcoming.map((l) => (
              <li key={l.index} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <span className="font-semibold tabular-nums">{formatCents(l.cents)}</span>
                  <span className="text-muted"> on {formatDueDate(l.date, today)}</span>
                </span>
                <RowButton
                  disabled={saving}
                  onClick={() =>
                    run(() =>
                      saveExtrasWithUndo(
                        debt.id,
                        {
                          monthly: debtExtras(debt).monthly ?? [],
                          lumpSums: debt.lumpSums.filter((_, i) => i !== l.index),
                        },
                        "One-time payment removed",
                      ),
                    )
                  }
                >
                  Remove
                  <span className="sr-only">
                    {" "}
                    {formatCents(l.cents)} on {formatDueDate(l.date, today)}
                  </span>
                </RowButton>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
