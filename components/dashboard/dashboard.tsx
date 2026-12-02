"use client";

import { useState } from "react";
import { Landing } from "@/components/landing/landing";
import {
  PageBody,
  PageHeader,
  PageSkeleton,
} from "@/components/layout/page-header";
import {
  buildDashboard,
  buildStatTiles,
  owedByProvider,
} from "@/lib/dashboard";
import { isDemoMode } from "@/lib/db";
import { todayISO } from "@/lib/format";
import { usePaySchedule, usePlans } from "@/lib/hooks";
import { DueSoonList } from "./due-soon-list";
import { EmptyState } from "./empty-state";
import { OverdueList } from "./overdue-list";
import { PaycheckHeadline } from "./paycheck-card";
import { PaycheckFlowCard } from "./paycheck-flow-card";
import { StackedWeeks } from "./stacked-weeks";
import { StatTiles } from "./stat-tiles";
import { TotalCard } from "./total-card";

export function Dashboard() {
  // The one place the dashboard reads the clock; everything below gets it as a prop.
  const [today] = useState(() => todayISO());
  const plans = usePlans();
  const schedule = usePaySchedule();
  if (plans === undefined || schedule === undefined) return <PageSkeleton />;
  if (plans.length === 0 && !isDemoMode()) {
    // A new visitor gets the landing page.
    return <Landing today={today} />;
  }
  if (plans.length === 0) {
    // In demo mode with every plan deleted: the plain empty state.
    return (
      <>
        <PageHeader title="Dashboard" hideTitleOnPhone />
        <PageBody>
          <EmptyState />
        </PageBody>
      </>
    );
  }

  const data = buildDashboard(plans, today, schedule);

  // How many status cards sit in the row under the total (the paycheck card
  // always shows), so the row can split evenly on wider screens.
  const cardCount =
    1 + (data.overdue.length > 0 ? 1 : 0) + (data.stackedWeeks.length > 0 ? 1 : 0);
  const cardSpan = CARD_SPAN[cardCount];

  /*
   * DOM order is the phone order. Tablet: a 2-column grid. Laptop and up: a
   * 6-column grid, so 1–3 status cards always fill the row. Next 14 days and
   * the button use `order` to sit below the cards on tablet and up.
   */
  return (
    <>
    <PageHeader title="Dashboard" hideTitleOnPhone />
    <PageBody>
    <div className="flex flex-col gap-6 md:grid md:grid-cols-2 lg:grid-cols-6 lg:gap-8">
      <StatTiles
        tiles={buildStatTiles(plans, today, schedule)}
        className="hidden md:col-span-full md:block"
      />
      <PaycheckFlowCard
        items={plans}
        schedule={schedule}
        today={today}
        className="hidden md:col-span-full md:block"
      />
      {/* Phones keep the total card until the phone layout lands. */}
      <TotalCard
        data={data}
        owed={owedByProvider(plans)}
        today={today}
        className="md:hidden"
      />
      <PaycheckHeadline
        next={data.nextPaycheck}
        schedule={schedule}
        today={today}
        className={cardCount === 3 ? PAYCHECK_SPAN_OF_3 : cardSpan}
      />
      <OverdueList
        items={data.overdue}
        totalCents={data.overdueCents}
        today={today}
        className={cardSpan}
      />
      <DueSoonList
        items={data.dueSoon}
        today={today}
        className="md:order-1 md:col-span-full"
      />
      <StackedWeeks
        weeks={data.stackedWeeks}
        today={today}
        className={cardSpan}
      />
    </div>
    </PageBody>
    </>
  );
}

/**
 * Column spans for the status cards, by how many there are. With three, a
 * 1024–1279px laptop gives the paycheck card its own row (three columns
 * there are too narrow for the ring and its sentence) and the other two
 * share the next row; from 1280px all three sit in one row.
 */
const CARD_SPAN: Record<number, string> = {
  1: "md:col-span-2 lg:col-span-6",
  2: "lg:col-span-3",
  3: "lg:col-span-3 xl:col-span-2",
};
const PAYCHECK_SPAN_OF_3 = "md:col-span-2 lg:col-span-6 xl:col-span-2";
