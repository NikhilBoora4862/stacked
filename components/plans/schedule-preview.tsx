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
    <section aria-label="Payment schedule preview" className="surface p-5">
      <p className="text-[15px] font-semibold">
        {payments.length} {payments.length === 1 ? "payment" : "payments"}
        {totalInterestCents > 0 &&
          `, ${formatCents(totalInterestCents)} interest`}
      </p>
      <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
        {shown.map((p) => (
          <li key={p.id} className="flex justify-between">
            <span className="text-muted">
              {formatDueDate(p.dueDate, today)}
            </span>
            <span className="font-semibold">{formatCents(p.amountCents)}</span>
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <p className="mt-1.5 text-[13px] text-muted">and {hidden} more</p>
      )}
    </section>
  );
}
