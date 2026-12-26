"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { LoadingSkeleton } from "@/components/browser-only";
import {
  buildCalendarMonth,
  monthKeyframes,
  monthMotion,
  parseMonthParam,
  shiftMonth,
  startOfMonthISO,
  toMonthParam,
  type MonthChange,
} from "@/lib/calendar";
import { todayISO } from "@/lib/format";
import { MOTION_EASING, motionDuration } from "@/lib/motion";
import { useBills, useDebts, usePlans } from "@/lib/hooks";
import type { ISODate } from "@/lib/types";
import { DayDetail } from "./day-detail";
import { MonthGrid } from "./month-grid";
import { MonthHeader } from "./month-header";
import { ProviderLegend } from "@/components/provider-colors";
import { AddToCalendar } from "@/components/add-to-calendar";
import { useVisit } from "@/components/use-visit";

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

  // A month change: Next and Previous slide the grid 16px the way you
  // pressed and fade it in; Today, links and the back button only fade it.
  // Never on the first render. Web Animations on the same element, so the
  // grid isn't remounted and keeps its focus.
  const change = useRef<MonthChange | null>(null);
  const shown = useRef(anchor);
  const gridRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (shown.current === anchor) return;
    shown.current = anchor;
    const motion = monthMotion(change.current);
    change.current = null;
    const duration = motionDuration("base");
    if (duration > 0) {
      gridRef.current?.animate(monthKeyframes(motion), {
        duration,
        easing: MOTION_EASING,
      });
    }
  }, [anchor]);

  const { key } = useVisit();
  const plans = usePlans();
  const debts = useDebts();
  const bills = useBills();
  if (plans === undefined || debts === undefined || bills === undefined) return <LoadingSkeleton />;

  const month = buildCalendarMonth(plans, anchor, today, { debts, bills });
  const week = month.weeks.find((w) => w.days.some((d) => d.date === selected));
  const day = week?.days.find((d) => d.date === selected);

  const goToMonth = (next: ISODate, how: MonthChange) => {
    change.current = how;
    const href =
      next === startOfMonthISO(today)
        ? "/calendar"
        : `/calendar?month=${toMonthParam(next)}`;
    if (next === anchor) {
      change.current = null;
      setSelected(defaultSelection(next));
    }
    else router.push(href, { scroll: false });
  };

  /*
   * The selected day's details sit below the month, and move to a sticky
   * side panel once the page column is 960px or wider (the month keeps at
   * least ~580px; any narrower and the panel would shrink the grid).
   */
  return (
    <div className="@container">
      <div className="space-y-4 @min-[960px]:grid @min-[960px]:grid-cols-[minmax(0,1fr)_22rem] @min-[960px]:items-start @min-[960px]:gap-x-8 @min-[960px]:space-y-0">
        <div className="space-y-4">
          <MonthHeader
            label={month.label}
            onPrev={() => goToMonth(shiftMonth(anchor, -1), "prev")}
            onNext={() => goToMonth(shiftMonth(anchor, 1), "next")}
            onToday={() => goToMonth(startOfMonthISO(today), "jump")}
            todayDisabled={anchor === startOfMonthISO(today) && selected === today}
          />
          <div className="surface space-y-3 px-2 pt-2 pb-4 md:px-4 md:pt-4 md:pb-5">
            <div ref={gridRef}>
              <MonthGrid
                key={key}
                month={month}
                selected={selected}
                onSelect={setSelected}
                today={today}
              />
            </div>
            <div className="px-2">
              <ProviderLegend
                providers={[...new Set(plans.map((p) => p.plan.provider))]}
                loans={debts.length + bills.length > 0}
              />
            </div>
          </div>
          {plans.length === 0 && (
            <p className="text-sm text-muted">
              <Link
                href="/plans/new"
                className="relative after:absolute after:-inset-x-1 after:-inset-y-3.5 font-semibold text-amber-text underline underline-offset-4"
              >
                Add a plan
              </Link>{" "}
              to see payments here.
            </p>
          )}
          <AddToCalendar buttonClassName="w-full sm:w-auto lg:h-[38px]" />
        </div>
        {day && (
          <div className="@min-[960px]:sticky @min-[960px]:top-10 @min-[960px]:pt-[3.75rem]">
            <DayDetail day={day} week={week} today={today} />
          </div>
        )}
      </div>
    </div>
  );
}
