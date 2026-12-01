"use client";

import { useState } from "react";
import { LoadingSkeleton } from "@/components/browser-only";
import { todayISO } from "@/lib/format";
import { usePaySchedule, usePlans } from "@/lib/hooks";
import { buildPaycheckView, PAYCHECK_COUNT } from "@/lib/paycheck";
import { cn } from "@/lib/utils";
import { DueBeforePayday } from "./due-before-payday";
import { PayScheduleForm } from "./pay-schedule-form";
import { PaycheckCard } from "./paycheck-card";
import { ScheduleSummary } from "./schedule-summary";

export function PaycheckView() {
  // The one place this page reads the clock; everything below gets it as a prop.
  const [today] = useState(() => todayISO());
  const [editing, setEditing] = useState(false);
  const plans = usePlans();
  const schedule = usePaySchedule();
  if (plans === undefined || schedule === undefined) return <LoadingSkeleton />;

  if (schedule === null || editing) {
    // Laptop and up: the form on the left, what you'll get on the right.
    return (
      <div className="lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-start lg:gap-x-12">
        <div className="max-w-xl space-y-4">
          <div>
            <h1 className="font-display text-4xl leading-tight lg:text-5xl">
              Your pay schedule
            </h1>
            <p className="mt-2 text-muted-foreground">
              See how much of each paycheck is already spoken for by Buy Now,
              Pay Later.
            </p>
          </div>
          <PayScheduleForm
            initial={schedule}
            today={today}
            onSaved={() => setEditing(false)}
            onCancel={schedule ? () => setEditing(false) : undefined}
          />
        </div>
        <aside
          aria-labelledby="what-you-see"
          className="surface hidden p-6 lg:sticky lg:top-10 lg:block"
        >
          <h2 id="what-you-see" className="font-display text-2xl leading-tight">
            What you&apos;ll see
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed marker:text-muted-foreground">
            <li>
              Your next {PAYCHECK_COUNT} paychecks, each with the share
              already planned for Buy Now, Pay Later.
            </li>
            <li>What&apos;s due before your next payday.</li>
            <li>What&apos;s left of each check after your plans.</li>
          </ul>
        </aside>
      </div>
    );
  }

  const view = buildPaycheckView(plans, schedule, today);
  const hasDueBefore = view.dueBeforePayday.length > 0;

  /*
   * Phone: one column. Tablet: paychecks in 2 columns. Laptop and up: what's
   * due before payday in a sticky left column, paychecks on the right.
   */
  return (
    <div className="space-y-6 lg:space-y-8">
      <div className="space-y-3 md:flex md:items-end md:justify-between md:gap-6 md:space-y-0">
        <h1 className="font-display text-4xl leading-tight lg:text-5xl">
          Your next paychecks
        </h1>
        <ScheduleSummary schedule={schedule} onEdit={() => setEditing(true)} />
      </div>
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
        <ol
          className={cn(
            "grid gap-3 md:grid-cols-2 md:gap-4",
            hasDueBefore ? "lg:grid-cols-1 xl:grid-cols-2" : "xl:grid-cols-3",
          )}
          aria-label="Upcoming paychecks"
        >
          {view.paychecks.map((check) => (
            <PaycheckCard key={check.payDate} check={check} today={today} />
          ))}
        </ol>
      </div>
    </div>
  );
}
