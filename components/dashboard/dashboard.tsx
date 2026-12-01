"use client";

import Link from "next/link";
import { useState } from "react";
import { AddPlanFab } from "@/components/add-plan-fab";
import { LoadingSkeleton } from "@/components/browser-only";
import { Landing } from "@/components/landing/landing";
import { buildDashboard } from "@/lib/dashboard";
import { isDemoMode } from "@/lib/db";
import { todayISO } from "@/lib/format";
import { usePaySchedule, usePlans } from "@/lib/hooks";
import { DueSoonList } from "./due-soon-list";
import { EmptyState } from "./empty-state";
import { OverdueList } from "./overdue-list";
import { PaycheckHeadline } from "./paycheck-card";
import { StackedWeeks } from "./stacked-weeks";
import { TotalCard } from "./total-card";

export function Dashboard() {
  // The one place the dashboard reads the clock; everything below gets it as a prop.
  const [today] = useState(() => todayISO());
  const plans = usePlans();
  const schedule = usePaySchedule();
  if (plans === undefined || schedule === undefined) return <LoadingSkeleton />;
  if (plans.length === 0) {
    // A new visitor gets the landing page; in demo mode, the plain empty state.
    return isDemoMode() ? <EmptyState /> : <Landing today={today} />;
  }

  const data = buildDashboard(plans, today, schedule);

  return (
    <>
      <h1 className="sr-only">Dashboard</h1>
      <div className="space-y-6">
        <TotalCard data={data} today={today} />
        <PaycheckHeadline
          next={data.nextPaycheck}
          schedule={schedule}
          today={today}
        />
        <OverdueList items={data.overdue} today={today} />
        <DueSoonList items={data.dueSoon} today={today} />
        <StackedWeeks weeks={data.stackedWeeks} />
        <Link
          href="/plans"
          className="block py-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          See all plans →
        </Link>
      </div>
      <AddPlanFab />
    </>
  );
}
