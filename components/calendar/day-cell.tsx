"use client";

import type { KeyboardEvent } from "react";
import { useJustBecame } from "@/components/use-just-became";
import { CheckIcon } from "lucide-react";
import type { CalendarDay } from "@/lib/calendar";
import { formatCents, formatCentsCompact, formatLongDate } from "@/lib/format";
import { providerLabel } from "@/lib/plan-form";
import { cn } from "@/lib/utils";
import { LoanDot, ProviderDot } from "@/components/provider-colors";

const MAX_DOTS = 3;

export function DayCell({
  day,
  today,
  selected,
  expanded,
  onSelect,
  onKeyDown,
}: {
  day: CalendarDay;
  today: string;
  selected: boolean;
  /** Its payments are showing in a popover. */
  expanded: boolean;
  onSelect: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const { payments, due, unpaidCents } = day;
  const count = payments.length + due.length;
  const hasPayments = count > 0;
  const overdue = payments.some((p) => p.tone === "overdue");
  // Nothing left to pay that day. A day with only loans or bills behind it
  // shows its amount, muted: there's no "paid" mark for those.
  const settled = unpaidCents === 0;
  const allPaid = settled && payments.length > 0;
  const shownCents = settled ? due.reduce((sum, d) => sum + d.amountCents, 0) : unpaidCents;
  const extra = count - MAX_DOTS;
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
      aria-label={dayLabel(day, today)}
      className={cn(
        "press relative flex h-16 w-full flex-col items-center gap-0.5 rounded-lg pt-1 md:h-20 md:gap-1 md:pt-2 xl:h-24 hover:bg-surface-2 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none",
        // Muted text (not opacity) so neighbouring-month dates keep 4.5:1.
        !day.inMonth && "text-muted",
        selected && "bg-surface-2 ring-2 ring-ring",
      )}
    >
      {justSelected && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 ring-out rounded-lg ring-2 ring-ring"
        />
      )}
      <span
        className={cn(
          "flex size-6 items-center justify-center rounded-md text-sm md:size-8 md:text-[15px]",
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
          {due.slice(0, Math.max(0, MAX_DOTS - payments.length)).map((d) => (
            <LoanDot key={d.id} className={cn("ring-1 ring-surface md:size-2", settled && "opacity-40")} />
          ))}
          {extra > 0 && (
            <span className="text-[11px] leading-none text-muted">
              +{extra}
            </span>
          )}
        </span>
      )}
      {hasPayments && (
        <span
          aria-hidden
          className={cn(
            "text-[11px] leading-tight font-semibold md:text-xs",
            overdue ? "text-red" : "text-ink",
            settled && "text-muted",
          )}
        >
          {allPaid ? (
            <CheckIcon className="size-3" />
          ) : (
            formatCentsCompact(shownCents)
          )}
        </span>
      )}
    </button>
  );
}

function dayLabel(day: CalendarDay, today: string): string {
  const date = formatLongDate(day.date, today);
  const n = day.payments.length;
  if (n + day.due.length === 0) return `${date}, no payments`;
  const others = day.due.map((d) => `${d.name} ${formatCents(d.amountCents)}`);
  if (n === 0) return `${date}, loans and bills: ${others.join(", ")}`;
  const providers = [
    ...new Set(day.payments.map((p) => providerLabel(p.provider))),
  ].join(", ");
  const owed =
    day.unpaidCents > 0 ? `${formatCents(day.unpaidCents)} due` : "all paid";
  const overdue = day.payments.some((p) => p.tone === "overdue")
    ? ", overdue"
    : "";
  return `${date}, ${n} ${n === 1 ? "payment" : "payments"}, ${owed}${overdue}, ${[providers, ...others].join(", ")}`;
}
