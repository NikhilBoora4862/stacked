"use client";

import { useId, useState } from "react";
import { Field } from "@/components/form-field";
import { SegmentedControl } from "@/components/segmented-control";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import type { ColumnMapping, MappingPreview } from "@/lib/statement";
import { mappingError } from "@/lib/statement-text";
import { cn } from "@/lib/utils";

type AmountMode = "amount" | "debit-credit";

const MODES: { value: AmountMode; label: string }[] = [
  { value: "amount", label: "One amount column" },
  { value: "debit-credit", label: "Debit and credit" },
];

/**
 * For a file no bank layout matches: which column is the date, the
 * description and the amount (or a debit and a credit column), with the
 * file's first 5 rows to go by.
 */
export function ColumnMappingStep({
  name,
  preview,
  busy,
  error,
  onRead,
  onSkip,
}: {
  name: string;
  preview: MappingPreview;
  busy: boolean;
  error: string | null;
  onRead: (mapping: ColumnMapping) => void;
  onSkip: () => void;
}) {
  const id = useId();
  const guess = preview.guess;
  const [mode, setMode] = useState<AmountMode>(guess.amount !== undefined || guess.debit === undefined ? "amount" : "debit-credit");
  const [m, setM] = useState<ColumnMapping>(guess);
  const [shown, setShown] = useState<string | null>(null);

  const mapping: ColumnMapping =
    mode === "amount"
      ? { headerRow: m.headerRow, date: m.date, description: m.description, amount: m.amount ?? 0, chargesAre: m.chargesAre }
      : { headerRow: m.headerRow, date: m.date, description: m.description, debit: m.debit ?? 0, credit: m.credit ?? 0, chargesAre: m.chargesAre };
  const chosen = new Set(
    [mapping.date, mapping.description, mapping.amount, mapping.debit, mapping.credit].filter((x): x is number => x !== undefined),
  );

  function column(key: "date" | "description" | "amount" | "debit" | "credit", label: string) {
    const fieldId = `${id}-${key}`;
    return (
      <Field id={fieldId} label={label}>
        <NativeSelect
          id={fieldId}
          value={String(mapping[key] ?? 0)}
          onChange={(e) => setM({ ...m, [key]: Number(e.target.value) })}
        >
          {preview.headers.map((h, i) => (
            <option key={i} value={i}>
              {h}
            </option>
          ))}
        </NativeSelect>
      </Field>
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = mappingError(mapping);
    setShown(problem);
    if (!problem) onRead(mapping);
  }

  const message = shown ?? error;

  return (
    <section aria-labelledby={`${id}-title`} className="surface p-5 lg:p-[22px]">
      <h2 id={`${id}-title`} className="text-[17px] font-bold">
        Choose the columns
      </h2>
      <p className="mt-1 text-sm text-muted">
        {name} isn&apos;t a layout Stacked knows. Pick which column is which,
        using the first rows below.
      </p>

      {/* Focusable, so a wide file's columns can be scrolled with the keyboard. */}
      <div
        role="region"
        aria-label={`First rows of ${name}`}
        tabIndex={0}
        className="mt-4 overflow-x-auto rounded-lg border border-line"
      >
        <table className="w-full text-left text-[13px]">
          <caption className="sr-only">The first {preview.rows.length} rows of {name}</caption>
          <thead>
            <tr>
              {preview.headers.map((h, i) => (
                <th
                  key={i}
                  scope="col"
                  className={cn(
                    "px-3 py-2 font-semibold whitespace-nowrap",
                    chosen.has(i) ? "bg-amber-bg text-amber-text-strong" : "bg-surface-2",
                  )}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {preview.rows.map((row, r) => (
              <tr key={r} className="border-t border-line">
                {preview.headers.map((_, i) => (
                  <td key={i} className="max-w-56 truncate px-3 py-2 whitespace-nowrap tabular-nums">
                    {row[i] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
        <div className="grid gap-4 md:grid-cols-2">
          {column("date", "Date")}
          {column("description", "Description")}
        </div>
        <SegmentedControl label="Amounts" options={MODES} value={mode} onChange={setMode} />
        {mode === "amount" ? (
          <div className="grid gap-4 md:grid-cols-2">
            {column("amount", "Amount")}
            <Field id={`${id}-sign`} label="Charges are written as">
              <NativeSelect
                id={`${id}-sign`}
                value={m.chargesAre}
                onChange={(e) => setM({ ...m, chargesAre: e.target.value as ColumnMapping["chargesAre"] })}
              >
                <option value="negative">Negative, like -12.34</option>
                <option value="positive">Positive, like 12.34</option>
              </NativeSelect>
            </Field>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {column("debit", "Debit (money out)")}
            {column("credit", "Credit (money in)")}
          </div>
        )}
        {message && (
          <p role="alert" className="text-sm font-medium text-red">
            {message}
          </p>
        )}
        <div className="flex flex-col gap-3 md:flex-row">
          <Button type="submit" size="lg" disabled={busy} className="w-full md:w-auto">
            {busy ? "Reading…" : "Read this file"}
          </Button>
          <Button type="button" size="lg" variant="ghost" onClick={onSkip} disabled={busy} className="w-full md:w-auto">
            Skip this file
          </Button>
        </div>
      </form>
    </section>
  );
}
