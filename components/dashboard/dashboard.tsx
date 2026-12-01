"use client";

import { format } from "date-fns";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LoadingSkeleton } from "@/components/browser-only";
import { Landing } from "@/components/landing/landing";
import { buttonVariants } from "@/components/ui/button";
import { buildDashboard, owedByProvider } from "@/lib/dashboard";
import { toDate } from "@/lib/dates";
import { isDemoMode } from "@/lib/db";
import { todayISO } from "@/lib/format";
import { usePaySchedule, usePlans } from "@/lib/hooks";
import { cn } from "@/lib/utils";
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
    <div className="flex flex-col gap-6 md:grid md:grid-cols-2 lg:grid-cols-6 lg:gap-8">
      <h1 className="font-display text-4xl leading-tight md:col-span-full lg:text-5xl">
        Here&apos;s where you stand,{" "}
        <em>{format(toDate(today), "EEEE")}</em>.
      </h1>
      <TotalCard
        data={data}
        owed={owedByProvider(plans)}
        today={today}
        className="md:col-span-full"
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
      {/* The sidebar has this button on laptop and up. */}
      <Link
        href="/plans/new"
        className={cn(
          buttonVariants(),
          "h-12 w-full text-base md:order-2 md:col-span-full lg:hidden",
        )}
      >
        <PlusIcon /> Add a plan
      </Link>
    </div>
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
