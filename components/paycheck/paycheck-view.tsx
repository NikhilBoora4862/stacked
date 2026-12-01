"use client";

import { useState } from "react";
import { LoadingSkeleton } from "@/components/browser-only";
import { todayISO } from "@/lib/format";
import { usePaySchedule, usePlans } from "@/lib/hooks";
import { buildPaycheckView } from "@/lib/paycheck";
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
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-semibold">Your pay schedule</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            See how much of each paycheck is already spoken for by Buy Now, Pay
            Later.
          </p>
        </div>
        <PayScheduleForm
          initial={schedule}
          today={today}
          onSaved={() => setEditing(false)}
          onCancel={schedule ? () => setEditing(false) : undefined}
        />
      </div>
    );
  }

  const view = buildPaycheckView(plans, schedule, today);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">Your next paychecks</h1>
        <ScheduleSummary schedule={schedule} onEdit={() => setEditing(true)} />
      </div>
      <DueBeforePayday
        items={view.dueBeforePayday}
        totalCents={view.dueBeforePaydayCents}
        firstPayDate={view.paychecks[0].payDate}
        today={today}
      />
      <ol className="space-y-3" aria-label="Upcoming paychecks">
        {view.paychecks.map((check) => (
          <PaycheckCard key={check.payDate} check={check} today={today} />
        ))}
      </ol>
    </div>
  );
}
