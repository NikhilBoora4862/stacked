"use client";

import { useMemo, useState } from "react";
import { MoneyField } from "@/components/money-field";
import { shortDollars, wholeDollars } from "@/lib/extra-simulator";
import { formatMonthYear } from "@/lib/format";
import { MAX_DEBT_CENTS } from "@/lib/debt-form";
import type { PlanWithPayments } from "@/lib/hooks";
import { comparePayoff, plannerDebts, STRATEGIES, type PayoffPlan } from "@/lib/payoff";
import { centsToDollarInput, parseDollarsToCents } from "@/lib/plan-form";
import type { Debt, ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Fact } from "./debt-card";
import { EstimateNote } from "./estimate-note";

const CHIPS = [0, 50_00, 100_00, 200_00];

/**
 * Two ways to pay everything off, Buy Now, Pay Later included, side by
 * side with an extra monthly amount. Nothing here is saved.
 */
export function PayoffPlanner({
  debts,
  plans,
  today,
}: {
  debts: Debt[];
  plans: PlanWithPayments[];
  today: ISODate;
}) {
  const [text, setText] = useState("100");
  const cents = text.trim() === "" ? 0 : parseDollarsToCents(text);
  const valid = cents !== null && cents <= MAX_DEBT_CENTS;
  // While what's typed can't be read, the last result stays.
  const [extra, setExtra] = useState(100_00);
  if (valid && cents !== extra) setExtra(cents);
  const all = useMemo(() => plannerDebts(debts, plans, today), [debts, plans, today]);
  const result = useMemo(() => comparePayoff(all, extra), [all, extra]);
  if (all.length < 2) return null;

  const { asIs, plans: byStrategy, savedByInterestFirstCents: saved } = result;
  return (
    <section id="planner" aria-labelledby="planner-title" className="surface scroll-mt-24 p-5 lg:p-[22px]">
      <h2 id="planner-title" className="text-[17px] font-bold">
        Payoff planner
      </h2>
      <p className="mt-0.5 max-w-2xl text-[13px] text-muted">
        Every loan and card, and your Buy Now, Pay Later plans. Each keeps its
        usual payment; the extra goes to one debt at a time, and when one is
        paid off, its payment moves to the next. Nothing here is saved.
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-52">
          <MoneyField
            id="planner-extra"
            label="Extra each month"
            value={text}
            placeholder="0"
            error={valid ? undefined : "Enter an amount like 100."}
            onChange={setText}
          />
        </div>
        <div role="group" aria-label="Quick amounts" className="flex flex-wrap gap-2">
          {CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={valid && cents === c}
              onClick={() => setText(c === 0 ? "0" : centsToDollarInput(c))}
              className={cn(
                "press h-11 min-w-11 rounded-lg border px-3.5 text-sm font-semibold tabular-nums",
                valid && cents === c
                  ? "border-amber bg-amber-bg text-amber-text-strong"
                  : "border-line-2 bg-surface hover:bg-surface-2",
              )}
            >
              {shortDollars(c)}
            </button>
          ))}
        </div>
      </div>

      <p aria-live="polite" className="mt-4 text-[15px] font-semibold">
        {comparison(saved)}
      </p>
      <div className="mt-3 grid gap-3.5 md:grid-cols-2">
        {STRATEGIES.map((s) => (
          <Strategy key={s.value} title={s.label} blurb={s.blurb} plan={byStrategy[s.value]} />
        ))}
      </div>
      <p className="mt-3 text-[13px] text-muted">
        {asIs.debtFreeDate
          ? `With today's payments and nothing moved: debt-free ${formatMonthYear(asIs.debtFreeDate)}, ${wholeDollars(asIs.interestCents)} in interest.`
          : "With today's payments and nothing moved, at least one of these is never paid off."}
      </p>
      <EstimateNote className="mt-1" />
    </section>
  );
}

function comparison(saved: number | null): string {
  if (saved === null) return "At these payments, at least one of these is never paid off.";
  if (Math.abs(saved) < 100) return "Both come to about the same interest.";
  return saved > 0
    ? `Highest interest first pays ${wholeDollars(saved)} less in interest.`
    : `Smallest balance first pays ${wholeDollars(-saved)} less in interest.`;
}

function Strategy({ title, blurb, plan }: { title: string; blurb: string; plan: PayoffPlan }) {
  return (
    <section aria-label={title} className="rounded-lg border border-line p-4">
      <h3 className="text-[15px] font-bold">{title}</h3>
      <p className="text-[13px] text-muted">{blurb}</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-[13px]">
        <Fact
          label="Debt-free"
          value={plan.debtFreeDate ? formatMonthYear(plan.debtFreeDate) : "Not at these payments"}
        />
        {plan.debtFreeDate && <Fact label="Total interest" value={wholeDollars(plan.interestCents)} />}
      </dl>
      <h4 className="mt-4 text-[13px] font-semibold text-muted">Paid off in this order</h4>
      <ol className="mt-1">
        {plan.order.map((step, i) => (
          <li key={step.id} className="flex items-baseline gap-2.5 border-t border-line py-2 text-sm first:border-t-0">
            <span aria-hidden className="w-4 shrink-0 font-semibold text-muted tabular-nums">
              {i + 1}
            </span>
            <span className="min-w-0 flex-1 truncate font-medium">{step.name}</span>
            <span className="shrink-0 text-[13px] text-muted">{formatMonthYear(step.date)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
