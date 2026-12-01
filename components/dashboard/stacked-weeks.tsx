import type { StackedWeekSummary } from "@/lib/dashboard";
import { formatCents, formatDueDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const list = new Intl.ListFormat("en-US", {
  style: "long",
  type: "conjunction",
});

export function StackedWeeks({
  weeks,
  today,
  className,
}: {
  weeks: StackedWeekSummary[];
  today: string;
  className?: string;
}) {
  if (weeks.length === 0) return null;

  const [first, ...rest] = weeks;
  const n = first.payments.length;

  return (
    <section
      aria-labelledby="stacked-weeks"
      className={cn(
        "rounded-2xl border border-stacked-border bg-stacked-surface p-5 text-stacked-body",
        className,
      )}
    >
      <h2
        id="stacked-weeks"
        className="font-display text-3xl leading-tight text-stacked-heading"
      >
        A busy week is coming.
      </h2>
      <p className="mt-1 tabular-nums">
        {n} {n === 1 ? "payment" : "payments"}, {formatCents(first.totalCents)},
        the week of {formatDueDate(first.weekStart, today)}.
      </p>
      {rest.length > 0 && (
        <p className="mt-2 text-sm tabular-nums">
          Also busy: the {rest.length === 1 ? "week" : "weeks"} of{" "}
          {list.format(rest.map((w) => formatDueDate(w.weekStart, today)))}.
        </p>
      )}
    </section>
  );
}
