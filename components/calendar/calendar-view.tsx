"use client";

import Link from "next/link";
import { useState } from "react";
import { LoadingSkeleton } from "@/components/browser-only";
import {
  buildCalendarMonth,
  shiftMonth,
  startOfMonthISO,
} from "@/lib/calendar";
import { todayISO } from "@/lib/format";
import { usePlans } from "@/lib/hooks";
import type { ISODate } from "@/lib/types";
import { DayDetail } from "./day-detail";
import { MonthGrid } from "./month-grid";
import { MonthHeader } from "./month-header";
import { ProviderLegend } from "./provider-colors";

export function CalendarView() {
  // The one place the calendar reads the clock; everything below gets it as a prop.
  const [today] = useState(() => todayISO());
  const [anchor, setAnchor] = useState(() => startOfMonthISO(today));
  const [selected, setSelected] = useState<ISODate>(today);
  const plans = usePlans();
  if (plans === undefined) return <LoadingSkeleton />;

  const month = buildCalendarMonth(plans, anchor, today);
  const week = month.weeks.find((w) => w.days.some((d) => d.date === selected));
  const day = week?.days.find((d) => d.date === selected);

  const goToMonth = (next: ISODate) => {
    setAnchor(next);
    setSelected(next.slice(0, 7) === today.slice(0, 7) ? today : next);
  };

  return (
    <div className="space-y-4">
      <MonthHeader
        label={month.label}
        onPrev={() => goToMonth(shiftMonth(anchor, -1))}
        onNext={() => goToMonth(shiftMonth(anchor, 1))}
        onToday={() => goToMonth(startOfMonthISO(today))}
        todayDisabled={anchor === startOfMonthISO(today) && selected === today}
      />
      <MonthGrid month={month} selected={selected} onSelect={setSelected} />
      <ProviderLegend
        providers={[...new Set(plans.map((p) => p.plan.provider))]}
      />
      {plans.length === 0 && (
        <p className="text-sm text-muted-foreground">
          <Link
            href="/plans/new"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Add a plan
          </Link>{" "}
          to see payments here.
        </p>
      )}
      {day && <DayDetail day={day} week={week} today={today} />}
    </div>
  );
}
