"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { LoadingSkeleton } from "@/components/browser-only";
import {
  buildCalendarMonth,
  parseMonthParam,
  shiftMonth,
  startOfMonthISO,
  toMonthParam,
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
  // The viewed month lives in the URL (?month=YYYY-MM) so refresh, sharing
  // and the back button all work. Bad or missing values show this month.
  const router = useRouter();
  const anchor = parseMonthParam(useSearchParams().get("month"), today);
  const defaultSelection = (month: ISODate) =>
    month === startOfMonthISO(today) ? today : month;

  // Reset the selected day whenever the month changes, including via the
  // back button (adjusting state during render, not in an effect).
  const [selection, setSelection] = useState(() => ({
    anchor,
    date: defaultSelection(anchor),
  }));
  if (selection.anchor !== anchor) {
    setSelection({ anchor, date: defaultSelection(anchor) });
  }
  const selected = selection.anchor === anchor ? selection.date : defaultSelection(anchor);
  const setSelected = (date: ISODate) => setSelection({ anchor, date });

  const plans = usePlans();
  if (plans === undefined) return <LoadingSkeleton />;

  const month = buildCalendarMonth(plans, anchor, today);
  const week = month.weeks.find((w) => w.days.some((d) => d.date === selected));
  const day = week?.days.find((d) => d.date === selected);

  const goToMonth = (next: ISODate) => {
    const href =
      next === startOfMonthISO(today)
        ? "/calendar"
        : `/calendar?month=${toMonthParam(next)}`;
    if (next === anchor) setSelected(defaultSelection(next));
    else router.push(href, { scroll: false });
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
