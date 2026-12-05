"use client";

import { TrendCard } from "@/components/ui/trend-chart";
import { monthlyCharges, trendEnds } from "@/lib/trend";
import type { ISODate, Subscription } from "@/lib/types";

const MONTHS = 12;

/** What subscriptions charge each month for the next 12, a yearly renewal its own peak. */
export function ChargesTrendCard({ subs, today }: { subs: Subscription[]; today: ISODate }) {
  const points = monthlyCharges(subs, today, MONTHS);
  const [startLabel, endLabel] = trendEnds(points, "month", today);
  return (
    <TrendCard
      id="charges-by-month"
      title="Charges by month"
      caption={`The next ${MONTHS} months, in all`}
      points={points}
      unit="month"
      today={today}
      startLabel={startLabel}
      endLabel={endLabel}
    />
  );
}
