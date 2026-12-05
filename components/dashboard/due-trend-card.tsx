"use client";

import { TrendCard } from "@/components/ui/trend-chart";
import type { PlanWithPayments } from "@/lib/hooks";
import { trendEnds, weeklyDue } from "@/lib/trend";
import type { ISODate } from "@/lib/types";

const WEEKS = 8;

/** What's due each week for the next 8 weeks, across every plan. */
export function DueTrendCard({
  items,
  today,
  className,
}: {
  items: PlanWithPayments[];
  today: ISODate;
  className?: string;
}) {
  const points = weeklyDue(
    items.flatMap((p) => p.payments),
    today,
    WEEKS,
  );
  const [startLabel, endLabel] = trendEnds(points, "week", today);
  return (
    <TrendCard
      id="due-by-week"
      title="Due by week"
      caption={`The next ${WEEKS} weeks, in all`}
      points={points}
      unit="week"
      today={today}
      startLabel={startLabel}
      endLabel={endLabel}
      className={className}
    />
  );
}
