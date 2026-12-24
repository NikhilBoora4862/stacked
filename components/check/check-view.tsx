"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LoadingSkeleton } from "@/components/browser-only";
import { PaycheckFlowCard } from "@/components/dashboard/paycheck-flow-card";
import { describedBy, Field } from "@/components/form-field";
import { navigateWithTransition } from "@/components/page-transitions";
import { SegmentedControl } from "@/components/segmented-control";
import { KeptWhere } from "@/components/sync/kept-where";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { loadCheckDraft, saveCheckDraft } from "@/lib/check-draft";
import { EARLIEST_DATE, latestFormDate } from "@/lib/dates";
import {
  formatCents,
  formatCentsCompact,
  formatDueDate,
  formatPercent,
  formatSignedCents,
  todayISO,
} from "@/lib/format";
import { useBills, useDebts, usePaySchedule, usePlans, useSubscriptions } from "@/lib/hooks";
import {
  MONTHLY_MAX_INSTALLMENTS,
  MONTHLY_MIN_INSTALLMENTS,
  PROVIDERS,
} from "@/lib/plan-form";
import {
  defaultCheckValues,
  leftForEverythingElse,
  leftLabel,
  loansCountedLine,
  parseCheckForm,
  weekLabel,
  PREVIEW_PLAN_ID,
  scheduleLine,
  simulatePlan,
  simulationSentence,
  withProvider,
  type CheckFormValues,
  type CheckSplit,
  type SimPaycheck,
  type SimWeek,
  type Simulation,
} from "@/lib/simulate";
import type { ISODate, Provider } from "@/lib/types";
import { cn } from "@/lib/utils";

const SPLITS: { value: CheckSplit; label: string }[] = [
  { value: "pay_in_4", label: "Pay in 4" },
  { value: "monthly", label: "Monthly" },
];

const monthsHint = `${MONTHLY_MIN_INSTALLMENTS}–${MONTHLY_MAX_INSTALLMENTS} months`;

/**
 * "Can I afford it?": a plan you haven't taken, tried against your plans,
 * loans, bills, subscriptions and pay. Nothing is saved; "Add this plan" opens Add plan
 * with it filled in.
 */
export function CheckView() {
  // The one place this page reads the clock; everything below gets it as a prop.
  const [today] = useState(() => todayISO());
  const plans = usePlans();
  const schedule = usePaySchedule();
  const subs = useSubscriptions();
  const debts = useDebts();
  const bills = useBills();
  const [values, setValues] = useState<CheckFormValues>(
    () => loadCheckDraft() ?? defaultCheckValues(today),
  );
  useEffect(() => saveCheckDraft(values), [values]);
  const router = useRouter();

  if (
    plans === undefined ||
    schedule === undefined ||
    subs === undefined ||
    debts === undefined ||
    bills === undefined
  ) {
    return <LoadingSkeleton />;
  }
  if (schedule === null) return <NoPaySchedule />;

  const parsed = parseCheckForm(values, today);
  // No error until there's a price to check.
  const errors = parsed.ok || values.amount.trim() === "" ? {} : parsed.errors;
  const sim = simulatePlan({
    items: plans,
    subscriptions: subs,
    debts,
    bills,
    schedule,
    plan: parsed.ok ? parsed.plan : null,
    today,
  });
  const sentence = simulationSentence(sim, today);
  const left = sim.paychecks && leftForEverythingElse(sim.paychecks);
  const set = <K extends keyof CheckFormValues>(k: K, v: CheckFormValues[K]) =>
    setValues((old) => ({ ...old, [k]: v }));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
        <form
          noValidate
          onSubmit={(e) => e.preventDefault()}
          aria-label="The purchase"
          className="surface space-y-5 p-5 lg:p-[22px]"
        >
          <div className="grid grid-cols-2 gap-3">
            <Field id="price" label="Price" error={errors.amount}>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
                  $
                </span>
                <Input
                  id="price"
                  className="h-11 pl-6 text-base tabular-nums"
                  inputMode="decimal"
                  placeholder="0.00"
                  autoComplete="off"
                  value={values.amount}
                  aria-invalid={!!errors.amount}
                  aria-describedby={describedBy("price", { error: errors.amount })}
                  onChange={(e) => set("amount", e.target.value)}
                />
              </div>
            </Field>
            <Field id="provider" label="Provider">
              <NativeSelect
                id="provider"
                value={values.provider}
                onChange={(e) =>
                  setValues((v) => withProvider(v, e.target.value as Provider))
                }
              >
                {PROVIDERS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>

          <div className="space-y-1.5">
            <p aria-hidden className="text-sm font-medium">
              Split
            </p>
            <SegmentedControl
              label="Split"
              options={SPLITS}
              value={values.split}
              onChange={(split) => set("split", split)}
              className="h-11"
            />
          </div>

          {values.split === "monthly" && (
            <div className="grid grid-cols-2 gap-3">
              <Field id="months" label="Months" error={errors.months} hint={monthsHint}>
                <Input
                  id="months"
                  className="h-11 text-base tabular-nums"
                  inputMode="numeric"
                  value={values.months}
                  aria-invalid={!!errors.months}
                  aria-describedby={describedBy("months", {
                    error: errors.months,
                    hint: monthsHint,
                  })}
                  onChange={(e) => set("months", e.target.value)}
                />
              </Field>
              <Field id="apr" label="APR %" error={errors.apr}>
                <Input
                  id="apr"
                  className="h-11 text-base tabular-nums"
                  inputMode="decimal"
                  placeholder="0"
                  value={values.apr}
                  aria-invalid={!!errors.apr}
                  aria-describedby={describedBy("apr", { error: errors.apr })}
                  onChange={(e) => set("apr", e.target.value)}
                />
              </Field>
            </div>
          )}

          <Field
            id="first-date"
            label={values.split === "pay_in_4" ? "First payment" : "Purchase date"}
            error={errors.startDate}
            hint={dateHint(sim, values.split, today)}
          >
            <Input
              id="first-date"
              type="date"
              min={EARLIEST_DATE}
              max={latestFormDate(today)}
              className="h-11 text-base"
              value={values.startDate}
              aria-invalid={!!errors.startDate}
              aria-describedby={describedBy("first-date", {
                error: errors.startDate,
                hint: dateHint(sim, values.split, today),
              })}
              onChange={(e) => set("startDate", e.target.value)}
            />
          </Field>
        </form>

        <section aria-labelledby="check-result" className="surface p-5 lg:p-[22px]">
          <h2 id="check-result" className="sr-only">
            What it would do
          </h2>
          {/* Read out as the numbers change. */}
          <p
            role="status"
            className={cn(
              "text-[15px] leading-snug font-semibold",
              sentence?.tone === "red" && "text-red",
            )}
          >
            {sentence
              ? sentence.text
              : "Enter a price to see what it would leave from your next two paychecks."}
          </p>
          {sim.plan && sim.payments.length > 0 && (
            <p className="mt-1 text-[13px] text-muted">
              {scheduleLine(sim.payments, today)}
              {sim.totalInterestCents > 0 &&
                `, ${formatCents(sim.totalInterestCents)} in interest`}
            </p>
          )}

          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            {sim.paychecks?.map((c) => (
              <BeforeAfter key={c.payDate} check={c} today={today} changed={!!sim.plan} />
            ))}
          </dl>
          {left && (
            <p className="mt-3 text-[13px] text-muted">
              Left for everything else, both checks:{" "}
              <span className="font-semibold text-ink">
                <Change
                  before={formatCents(left.beforeCents)}
                  after={sim.plan ? formatCents(left.afterCents) : null}
                />
              </span>
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button
              type="button"
              disabled={!parsed.ok}
              className="h-11 lg:h-[38px]"
              onClick={() => navigateWithTransition("/plans/new?from=check", router)}
            >
              Add this plan
            </Button>
            <p className="text-[13px] text-muted">Nothing is saved until you add it.</p>
          </div>
        </section>
      </div>

      <PaycheckFlowCard
        items={
          sim.plan
            ? [...plans, { plan: sim.plan, payments: sim.payments }]
            : plans
        }
        schedule={schedule}
        today={today}
        previewPlanId={PREVIEW_PLAN_ID}
        debts={debts}
        bills={bills}
      />

      <WeekBars weeks={sim.weeks} today={today} />
    </div>
  );
}

/** Under the date: when the payments fall. */
function dateHint(sim: Simulation, split: CheckSplit, today: ISODate): string {
  if (split === "pay_in_4") return "The day you buy, then every 2 weeks";
  const first = sim.payments[0];
  return first
    ? `First payment ${formatDueDate(first.dueDate, today)}, then monthly`
    : "The first payment is a month later";
}

/** "$413.10 → $288.10", read out as "would be". */
function Change({ before, after }: { before: string; after: string | null }) {
  return (
    <>
      {before}
      {after !== null && (
        <>
          <span aria-hidden className="mx-1 font-medium text-muted">
            →
          </span>
          <span className="sr-only"> would be </span>
          {after}
        </>
      )}
    </>
  );
}

/** "Left from Dec 11 check: $811.52 → $686.52", with BNPL's share under it. */
function BeforeAfter({
  check,
  today,
  changed,
}: {
  check: SimPaycheck;
  today: ISODate;
  changed: boolean;
}) {
  const after = check.after.leftCents;
  const counted = loansCountedLine(check);
  return (
    <div className="rounded-lg bg-surface-2 px-4 py-3">
      <dt className="text-[13px] font-medium text-muted">
        {leftLabel(check.payDate, today)}
      </dt>
      <dd className="mt-0.5 text-[17px] font-bold">
        <span className={cn(check.before.leftCents < 0 && "text-red")}>
          {formatSignedCents(check.before.leftCents)}
        </span>
        {changed && (
          <>
            <span aria-hidden className="mx-1.5 font-medium text-muted">
              →
            </span>
            <span className="sr-only"> would be </span>
            <span className={cn(after < 0 && "text-red")}>{formatSignedCents(after)}</span>
          </>
        )}
      </dd>
      <dd className="mt-0.5 text-[13px] text-muted">
        Buy Now, Pay Later {formatPercent(check.before.percentOfPay)}
        {changed && check.addedCents > 0 && (
          <>
            <span aria-hidden> → </span>
            <span className="sr-only"> would be </span>
            {formatPercent(check.after.percentOfPay)}
          </>
        )}{" "}
        of {formatCents(check.netPayCents)}
        {check.subscriptionCents > 0 &&
          `, plus ${formatCents(check.subscriptionCents)} in subscriptions`}
      </dd>
      {counted && <dd className="mt-1.5 text-[13px] text-muted">{counted}</dd>}
    </div>
  );
}

/**
 * Buy Now, Pay Later due each week for the next 6, Sunday to Saturday: what
 * you have now as a solid bar, this purchase outlined in amber on top. The
 * bars are a picture of the numbers above them; a hidden table repeats them.
 */
function WeekBars({ weeks, today }: { weeks: SimWeek[]; today: ISODate }) {
  const top = Math.max(1, ...weeks.map((w) => w.afterCents));
  const pct = (cents: number) => (cents > 0 ? Math.max(2, (cents * 100) / top) : 0);
  const label = (w: SimWeek, i: number) =>
    i === 0 ? "This week" : `Week of ${formatDueDate(w.weekStart, today)}`;
  return (
    <section aria-labelledby="check-weeks" className="surface px-5 pt-5 pb-5 lg:px-6 lg:pt-[22px]">
      <h2 id="check-weeks" className="text-[17px] font-bold">
        The next 6 weeks
      </h2>
      <p className="mt-[3px] text-[13px] text-muted">
        Buy Now, Pay Later due each week, this purchase outlined
      </p>
      <div aria-hidden className="mt-5 grid grid-cols-6 gap-2 sm:gap-4">
        {weeks.map((w) => (
          <div key={w.weekStart} className="flex min-w-0 flex-col items-stretch">
            <p className="truncate text-center text-xs font-semibold sm:text-[13px]">
              {formatCentsCompact(w.afterCents)}
            </p>
            <div className="mt-1.5 flex h-24 flex-col justify-end">
              {w.addedCents > 0 && (
                <div
                  className="rounded-sm border-[1.5px] border-amber-text transition-[height] duration-(--motion-slow) ease-motion"
                  style={{ height: `${pct(w.addedCents)}%` }}
                />
              )}
              {w.beforeCents > 0 && (
                <div
                  className={cn(
                    "rounded-sm transition-[height] duration-(--motion-slow) ease-motion",
                    w.addedCents > 0 && "mt-0.5",
                  )}
                  style={{
                    height: `${pct(w.beforeCents)}%`,
                    background:
                      "color-mix(in srgb, var(--flow-bnpl) var(--flow-mix), var(--surface))",
                  }}
                />
              )}
              <div className="h-px shrink-0 bg-line-2" />
            </div>
            <p className="mt-1.5 truncate text-center text-xs text-muted sm:text-[13px]">
              {weekLabel(w.weekStart)}
            </p>
          </div>
        ))}
      </div>
      {/* In a clipped box: an sr-only table can still be wider than its
          1px and push a phone page sideways. */}
      <div className="sr-only">
        <table>
          <caption>Buy Now, Pay Later due each week, before and with this purchase</caption>
          <thead>
            <tr>
              <th scope="col">Week</th>
              <th scope="col">Now</th>
              <th scope="col">This purchase</th>
              <th scope="col">Together</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w, i) => (
              <tr key={w.weekStart}>
                <th scope="row">{label(w, i)}</th>
                <td>{formatCents(w.beforeCents)}</td>
                <td>{formatCents(w.addedCents)}</td>
                <td>{formatCents(w.afterCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** No pay schedule: the check needs one, so it says where to add it. */
function NoPaySchedule() {
  return (
    <div className="surface mx-auto flex max-w-xl flex-col items-center px-6 py-12 text-center">
      <h2 className="text-[17px] font-bold">Add your pay schedule first</h2>
      <p className="mt-1.5 max-w-sm text-sm text-muted">
        To see what a purchase would leave from your next two paychecks,
        Stacked needs to know when you&apos;re paid and how much.
      </p>
      <Link href="/paycheck" className={cn(buttonVariants(), "mt-5 h-11 lg:h-[38px]")}>
        Add your pay schedule
      </Link>
      <p className="mt-3 text-[13px] text-muted">
        <KeptWhere what="Your data" />
      </p>
    </div>
  );
}
