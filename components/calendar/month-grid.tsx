import type { CalendarMonth } from "@/lib/calendar";
import type { ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DayCell } from "./day-cell";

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
}: {
  month: CalendarMonth;
  selected: ISODate;
  onSelect: (date: ISODate) => void;
}) {
  return (
    <table className="w-full table-fixed border-separate border-spacing-y-1">
      <caption className="sr-only">Payments in {month.label}</caption>
      <thead>
        <tr>
          {WEEKDAYS.map(([short, full]) => (
            <th
              key={full}
              scope="col"
              abbr={full}
              className="pb-1 text-xs font-medium text-muted-foreground"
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
                  // Subtle amber band, same tone as the dashboard's stacked-week warning.
                  week.stacked && "bg-amber-500/10",
                  week.stacked && i === 0 && "rounded-l-lg",
                  week.stacked && i === 6 && "rounded-r-lg",
                )}
              >
                {week.stacked && i === 0 && (
                  <span className="sr-only">Stacked week. </span>
                )}
                <DayCell
                  day={day}
                  selected={day.date === selected}
                  onSelect={() => onSelect(day.date)}
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
