import { formatCents, todayISO } from "@/lib/format";
import { leftoverNote, schedulePreview } from "@/lib/schedule-preview";
import type { Plan } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Live preview of the payments a plan will generate: a chip per payment
 * (date and amount) that updates as the form is typed in. The payment that
 * carries an uneven split's leftover cents says so.
 */
export function SchedulePreview({ plan }: { plan: Plan }) {
  const model = schedulePreview(plan, todayISO());
  const note = leftoverNote(model);
  const leftover =
    model.leftoverCents < 100
      ? `${model.leftoverCents}¢`
      : formatCents(model.leftoverCents);

  return (
    <section aria-label="Payment schedule preview" className="surface p-5">
      <p className="text-[15px] font-semibold">
        {model.count} {model.count === 1 ? "payment" : "payments"}
        {model.totalInterestCents > 0 &&
          `, ${formatCents(model.totalInterestCents)} interest`}
      </p>
      <ul className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
        {model.chips.map((c) => (
          <li
            key={c.key}
            className={cn(
              "rounded-lg border border-line bg-surface-2/60 px-3 py-2",
              c.carriesLeftover && "border-line-2",
            )}
          >
            <span className="block text-xs whitespace-nowrap text-muted tabular-nums">
              {c.dateLabel}
            </span>
            <span className="block text-[15px] font-bold tabular-nums">
              {formatCents(c.amountCents)}
            </span>
            {c.carriesLeftover && (
              <span className="block text-[11px] text-muted">
                incl. {leftover} extra
              </span>
            )}
          </li>
        ))}
      </ul>
      {model.hiddenCount > 0 && (
        <p className="mt-2 text-[13px] text-muted">
          and {model.hiddenCount} more
        </p>
      )}
      {/* Only when the chip that carries it is past the ones shown. */}
      {note && !model.chips.some((c) => c.carriesLeftover) && (
        <p className="mt-2 text-[13px] text-muted">{note}</p>
      )}
    </section>
  );
}
