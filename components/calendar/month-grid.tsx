"use client";

import dynamic from "next/dynamic";
import { useRef, useState, type KeyboardEvent } from "react";
import { useIdleOrNow } from "@/components/lazy";
import type { CalendarMonth } from "@/lib/calendar";
import { addDaysISO } from "@/lib/dates";
import type { ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DayCell } from "./day-cell";

// A day's popover (Base UI Popover) loads when the browser is idle, or on
// the first tap of a day.
const DayPopover = dynamic(
  () => import("./day-popover").then((m) => m.DayPopover),
  { ssr: false },
);

/** Days to move for each arrow/Home/End key, given the day's column (0 = Sun). */
function keyOffset(key: string, column: number): number | null {
  switch (key) {
    case "ArrowLeft":
      return -1;
    case "ArrowRight":
      return 1;
    case "ArrowUp":
      return -7;
    case "ArrowDown":
      return 7;
    case "Home":
      return -column;
    case "End":
      return 6 - column;
    default:
      return null;
  }
}

const WEEKDAYS = [
  ["S", "Sunday"],
  ["M", "Monday"],
  ["T", "Tuesday"],
  ["W", "Wednesday"],
  ["T", "Thursday"],
  ["F", "Friday"],
  ["S", "Saturday"],
] as const;

export function MonthGrid({
  month,
  selected,
  onSelect,
  today,
}: {
  month: CalendarMonth;
  selected: ISODate;
  onSelect: (date: ISODate) => void;
  today: ISODate;
}) {
  const tableRef = useRef<HTMLTableElement>(null);
  // The day whose payments are showing in a popover beside it.
  const [openDate, setOpenDate] = useState<ISODate | null>(null);
  const loadPopover = useIdleOrNow(openDate !== null);
  const openDay =
    month.weeks.flatMap((w) => w.days).find((d) => d.date === openDate) ?? null;
  const dayButton = (date: ISODate | null) =>
    date
      ? (tableRef.current?.querySelector<HTMLButtonElement>(
          `button[data-date="${date}"]`,
        ) ?? null)
      : null;

  const handleKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    date: ISODate,
    column: number,
  ) => {
    const offset = keyOffset(e.key, column);
    if (offset === null) return;
    e.preventDefault();
    const target = addDaysISO(date, offset);
    const button = tableRef.current?.querySelector<HTMLButtonElement>(
      `button[data-date="${target}"]`,
    );
    // Stay inside the visible grid; Prev/Next month buttons change months.
    if (!button) return;
    onSelect(target);
    button.focus();
  };

  return (
    <>
      <table
        ref={tableRef}
        className="w-full table-fixed border-separate border-spacing-y-1"
      >
        <caption className="sr-only">
          Payments in {month.label}. Use the arrow keys to move between days.
        </caption>
        <thead>
          <tr>
            {WEEKDAYS.map(([short, full]) => (
              <th
                key={full}
                scope="col"
                abbr={full}
                className="pb-1 text-xs font-semibold text-muted"
              >
                {short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {month.weeks.map((week) => (
            <tr key={week.weekStart}>
              {week.days.map((day, i) => (
                <td
                  key={day.date}
                  className={cn(
                    "p-0",
                    // Light amber band: amber always means "stacked week".
                    week.stacked && "bg-amber-bg",
                    week.stacked && i === 0 && "rounded-l-lg",
                    week.stacked && i === 6 && "rounded-r-lg",
                  )}
                >
                  {week.stacked && i === 0 && (
                    <span className="sr-only">Stacked week. </span>
                  )}
                  <DayCell
                    day={day}
                    today={today}
                    selected={day.date === selected}
                    expanded={day.date === openDate}
                    onSelect={() => {
                      onSelect(day.date);
                      if (day.payments.length + day.due.length > 0) setOpenDate(day.date);
                    }}
                    onKeyDown={(e) => handleKeyDown(e, day.date, i)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {loadPopover && (
        <DayPopover
          day={openDay}
          today={today}
          anchor={() => dayButton(openDate)}
          onClose={() => setOpenDate(null)}
        />
      )}
    </>
  );
}
