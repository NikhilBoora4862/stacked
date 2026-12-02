import { formatCents, formatDueDate, todayISO } from "@/lib/format";
import { generateSchedule } from "@/lib/schedule";
import type { Plan } from "@/lib/types";

/** Live preview of the payments a plan will generate. */
export function SchedulePreview({ plan }: { plan: Plan }) {
  const { payments, totalInterestCents } = generateSchedule(plan);
  const today = todayISO();
  const shown = payments.slice(0, 6);
  const hidden = payments.length - shown.length;

  return (
    <section aria-label="Payment schedule preview" className="rounded-2xl bg-surface-2 p-4">
      <p className="text-sm font-medium">
        {payments.length} {payments.length === 1 ? "payment" : "payments"}
        {totalInterestCents > 0 &&
          ` · ${formatCents(totalInterestCents)} interest`}
      </p>
      <ul className="mt-2 space-y-1 text-sm tabular-nums">
        {shown.map((p) => (
          <li key={p.id} className="flex justify-between">
            <span className="text-muted-foreground">
              {formatDueDate(p.dueDate, today)}
            </span>
            <span>{formatCents(p.amountCents)}</span>
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <p className="mt-1 text-xs text-muted-foreground">+ {hidden} more</p>
      )}
    </section>
  );
}
