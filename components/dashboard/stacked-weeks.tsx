import { TriangleAlertIcon } from "lucide-react";
import type { StackedWeekSummary } from "@/lib/dashboard";

export function StackedWeeks({ weeks }: { weeks: StackedWeekSummary[] }) {
  if (weeks.length === 0) return null;

  return (
    <section aria-labelledby="stacked-weeks">
      <h2 id="stacked-weeks" className="mb-2 font-semibold">
        Weeks where payments stack up
      </h2>
      <ul className="space-y-2">
        {weeks.map((week) => (
          <li
            key={week.weekStart}
            className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm"
          >
            <TriangleAlertIcon
              aria-hidden
              className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
            />
            <span className="tabular-nums">{week.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
