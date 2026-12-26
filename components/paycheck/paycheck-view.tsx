"use client";

import Link from "next/link";
import { useState } from "react";
import { LoadingSkeleton } from "@/components/browser-only";
import { useVisit } from "@/components/use-visit";
import { hasLoansOrBills } from "@/lib/dashboard";
import { todayISO } from "@/lib/format";
import { useBills, useDebts, usePaySchedule, usePlans } from "@/lib/hooks";
import { buildPaycheckView, PAYCHECK_COUNT } from "@/lib/paycheck";
import { cn } from "@/lib/utils";
import { DueBeforePayday } from "./due-before-payday";
import { PayScheduleForm } from "./pay-schedule-form";
import { PaycheckCard } from "./paycheck-card";
import { PaycheckDeck } from "./paycheck-deck";
import { ScheduleSummary } from "./schedule-summary";

export function PaycheckView() {
  // The one place this page reads the clock; everything below gets it as a prop.
  const [today] = useState(() => todayISO());
  // The visit it's being edited in: opened again, the page shows the paychecks.
  const { key } = useVisit();
  const [editing, setEditing] = useState<string | null>(null);
  const plans = usePlans();
  const schedule = usePaySchedule();
  const debts = useDebts();
  const bills = useBills();
  if (
    plans === undefined ||
    schedule === undefined ||
    debts === undefined ||
    bills === undefined
  ) {
    return <LoadingSkeleton />;
  }

  if (schedule === null || editing === key) {
    // Laptop and up: the form on the left, what you'll get on the right.
    return (
      <div className="mx-auto max-w-xl lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-start lg:gap-x-12">
        <div className="max-w-xl space-y-4">
          <div>
            <h2 className="text-[17px] font-bold">
              Your pay schedule
            </h2>
            <p className="mt-1 text-sm text-muted">
              See how much of each paycheck is already spoken for by Buy Now,
              Pay Later.
            </p>
          </div>
          <PayScheduleForm
            key={key}
            initial={schedule}
            today={today}
            onSaved={() => setEditing(null)}
            onCancel={schedule ? () => setEditing(null) : undefined}
          />
        </div>
        <aside
          aria-labelledby="what-you-see"
          className="surface hidden p-[22px] lg:sticky lg:top-10 lg:block"
        >
          <h2 id="what-you-see" className="text-[17px] font-bold">
            What you&apos;ll see
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed marker:text-muted">
            <li>
              Your next {PAYCHECK_COUNT} paychecks, each with the share
              already planned for Buy Now, Pay Later.
            </li>
            <li>What&apos;s due before your next payday.</li>
            <li>
              What&apos;s left of each check after your plans, and after any
              loans and bills you&apos;ve added.
            </li>
          </ul>
        </aside>
      </div>
    );
  }

  const view = buildPaycheckView(plans, schedule, today, { debts, bills });
  const showLoans = hasLoansOrBills({ debts, bills });
  const hasDueBefore = view.dueBeforePayday.length > 0;

  /*
   * Paychecks: as many columns as fit with cards at least 300px. Laptop and
   * up: what's due before payday in a sticky left column, paychecks on the
   * right.
   */
  return (
    <div className="space-y-6 lg:space-y-8">
      <div className="space-y-3 md:flex md:items-end md:justify-between md:gap-6 md:space-y-0">
        <h2 className="text-[17px] font-bold">
          Your next paychecks
        </h2>
        <ScheduleSummary schedule={schedule} onEdit={() => setEditing(key)} />
      </div>
      {/* No plans yet: every check reads 0%, so point to the one next step
          (the same line the calendar shows). */}
      {plans.length === 0 && (
        <p className="text-sm text-muted">
          <Link
            href="/plans/new"
            className="relative after:absolute after:-inset-x-1 after:-inset-y-3.5 font-semibold text-amber-text underline underline-offset-4"
          >
            Add a plan
          </Link>{" "}
          to see how much of each paycheck it takes.
        </p>
      )}
      <div
        className={cn(
          "space-y-6",
          hasDueBefore &&
            "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-start lg:gap-8 lg:space-y-0",
        )}
      >
        <DueBeforePayday
          items={view.dueBeforePayday}
          totalCents={view.dueBeforePaydayCents}
          firstPayDate={view.paychecks[0].payDate}
          today={today}
          className="lg:sticky lg:top-10"
        />
        <PaycheckDeck count={view.paychecks.length}>
          {view.paychecks.map((check) => (
            <PaycheckCard
              key={check.payDate}
              check={check}
              showLoans={showLoans}
              today={today}
            />
          ))}
        </PaycheckDeck>
      </div>
    </div>
  );
}
