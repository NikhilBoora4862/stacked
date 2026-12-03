"use client";

import type { KeyboardEvent } from "react";
import { useJustBecame } from "@/components/use-just-became";
import { CheckIcon } from "lucide-react";
import { format } from "date-fns";
import type { CalendarDay } from "@/lib/calendar";
import { toDate } from "@/lib/dates";
import { formatCents, formatCentsCompact } from "@/lib/format";
import { providerLabel } from "@/lib/plan-form";
import { cn } from "@/lib/utils";
import { ProviderDot } from "@/components/provider-colors";

const MAX_DOTS = 3;

export function DayCell({
  day,
  selected,
  expanded,
  onSelect,
  onKeyDown,
}: {
  day: CalendarDay;
  selected: boolean;
  /** Its payments are showing in a popover. */
  expanded: boolean;
  onSelect: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const { payments, unpaidCents } = day;
  const hasPayments = payments.length > 0;
  const overdue = payments.some((p) => p.tone === "overdue");
  const allPaid = hasPayments && payments.every((p) => p.tone === "paid");
  const extra = payments.length - MAX_DOTS;
  // Picked by the user (not selected on load): a ring spreads out once from
  // the day's center. The steady ring and aria-pressed carry the state.
  const justSelected = useJustBecame(selected);

  return (
    <button
      type="button"
      onClick={onSelect}
      onKeyDown={onKeyDown}
      data-date={day.date}
      // Roving tabindex: only the selected day is in the tab order; arrow
      // keys move between days (see MonthGrid).
      tabIndex={selected ? 0 : -1}
      aria-pressed={selected}
      // Days with payments open them in a popover.
      aria-haspopup={hasPayments ? "dialog" : undefined}
      aria-expanded={hasPayments ? expanded : undefined}
      aria-current={day.isToday ? "date" : undefined}
      aria-label={dayLabel(day)}
      className={cn(
        "relative flex h-16 w-full flex-col items-center gap-0.5 rounded-xl pt-1 transition-colors md:h-20 md:gap-1 md:pt-2 xl:h-24 hover:bg-surface-2 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none",
        // Muted text (not opacity) so neighbouring-month dates keep 4.5:1.
        !day.inMonth && "text-muted",
        selected && "bg-surface-2 ring-2 ring-ring",
      )}
    >
      {justSelected && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 animate-[ring-out_var(--motion-slow)_var(--motion-ease)_both] rounded-xl ring-2 ring-ring"
        />
      )}
      <span
        className={cn(
          "flex size-6 items-center justify-center rounded-md text-sm md:size-8 md:rounded-lg md:text-[15px]",
          day.isToday && "bg-amber font-bold text-on-amber",
        )}
      >
        {Number(day.date.slice(8))}
      </span>
      {hasPayments && (
        <span aria-hidden className="flex h-2 items-center gap-0.5 md:gap-1">
          {payments.slice(0, MAX_DOTS).map((p) => (
            <ProviderDot
              key={p.payment.id}
              provider={p.provider}
              // A hairline in the card colour keeps tan and gold dots from
              // blending into the amber stacked-week band.
              className={cn(
                "ring-1 ring-surface md:size-2",
                p.tone === "paid" && "opacity-40",
              )}
            />
          ))}
          {extra > 0 && (
            <span className="text-[9px] leading-none text-muted">
              +{extra}
            </span>
          )}
        </span>
      )}
      {hasPayments && (
        <span
          aria-hidden
          className={cn(
            "text-[10px] leading-tight font-semibold md:text-xs",
            overdue ? "text-red" : "text-ink",
            allPaid && "text-muted",
          )}
        >
          {allPaid ? (
            <CheckIcon className="size-3" />
          ) : (
            formatCentsCompact(unpaidCents)
          )}
        </span>
      )}
    </button>
  );
}

function dayLabel(day: CalendarDay): string {
  const date = format(toDate(day.date), "EEEE, MMMM d");
  const n = day.payments.length;
  if (n === 0) return `${date}, no payments`;
  const providers = [
    ...new Set(day.payments.map((p) => providerLabel(p.provider))),
  ].join(", ");
  const owed =
    day.unpaidCents > 0 ? `${formatCents(day.unpaidCents)} due` : "all paid";
  const overdue = day.payments.some((p) => p.tone === "overdue")
    ? ", overdue"
    : "";
  return `${date}, ${n} ${n === 1 ? "payment" : "payments"}, ${owed}${overdue}, ${providers}`;
}
