"use client";

import { Popover } from "@base-ui/react/popover";
import { format } from "date-fns";
import { CheckIcon } from "lucide-react";
import { useState } from "react";
import { changePaymentStatus } from "@/components/plan-actions";
import { StoreAvatar } from "@/components/store-avatar";
import { Button } from "@/components/ui/button";
import type { CalendarDay, CalendarPayment } from "@/lib/calendar";
import { toDate } from "@/lib/dates";
import { formatCents } from "@/lib/format";
import { SAVE_FAILED } from "@/lib/messages";
import { providerLabel } from "@/lib/plan-form";
import { cn } from "@/lib/utils";

/**
 * The payments on one day, next to the day: each with its amount and Mark
 * paid. Opened by clicking (or Enter/Space on) a day with payments. Esc or a
 * click outside closes it, and focus goes back to the day.
 */
export function DayPopover({
  day,
  anchor,
  onClose,
}: {
  day: CalendarDay | null;
  anchor: () => HTMLElement | null;
  onClose: () => void;
}) {
  return (
    <Popover.Root
      open={day !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Popover.Portal>
        <Popover.Positioner
          anchor={anchor}
          side="bottom"
          sideOffset={6}
          collisionPadding={16}
          className="z-40"
        >
          <Popover.Popup
            finalFocus={() => anchor()}
            className="w-[min(20rem,calc(100vw-2rem))] origin-(--transform-origin) rounded-xl border border-line bg-surface p-1.5 text-ink shadow-[0_1px_2px_rgba(22,24,29,0.06),0_12px_32px_-8px_rgba(22,24,29,0.22)] transition-[transform,opacity] duration-(--motion-fast) ease-motion outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0"
          >
            {day && <DayPayments key={day.date} day={day} />}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function DayPayments({ day }: { day: CalendarDay }) {
  return (
    <>
      <Popover.Title className="px-2.5 pt-1.5 pb-1 text-sm font-bold">
        {format(toDate(day.date), "EEEE, MMMM d")}
      </Popover.Title>
      <ul className="divide-y divide-line">
        {day.payments.map((p) => (
          <PopoverRow key={p.payment.id} item={p} />
        ))}
      </ul>
    </>
  );
}

function PopoverRow({ item }: { item: CalendarPayment }) {
  const { payment, merchant, provider, planId, index, tone } = item;
  const paid = payment.status === "paid";
  // Marked paid here: the button stays (as a green check) so focus does too.
  const [markedHere, setMarkedHere] = useState(false);
  // Only while it's actually paid: after an Undo the row offers Mark paid again.
  const justPaid = markedHere && paid;
  const [error, setError] = useState(false);

  async function markPaid() {
    setMarkedHere(true);
    setError(false);
    try {
      await changePaymentStatus(planId, index, "paid");
    } catch {
      setMarkedHere(false);
      setError(true);
    }
  }

  return (
    <li className="flex flex-wrap items-center gap-x-2.5 gap-y-1 px-2.5 py-2">
      <StoreAvatar
        merchant={merchant}
        provider={provider}
        className={cn(
          "size-8 shrink-0 rounded-lg text-xs font-bold",
          paid && !justPaid && "opacity-50",
        )}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{merchant}</p>
        <p
          className={cn(
            "truncate text-xs",
            tone === "overdue" && !paid ? "font-medium text-red" : "text-muted",
          )}
        >
          {providerLabel(provider)}
          {tone === "overdue" && !paid && ", overdue"}
        </p>
      </div>
      <span
        className={cn(
          "text-right text-sm font-bold tabular-nums",
          paid && !justPaid && "text-muted",
        )}
      >
        {formatCents(payment.amountCents)}
      </span>
      {paid && !justPaid ? (
        <span className="flex h-9 w-[5.5rem] items-center justify-center gap-1 text-xs font-semibold text-muted">
          <CheckIcon aria-hidden className="size-3.5" strokeWidth={2.4} />
          Paid
        </span>
      ) : (
        <Button
          size="sm"
          className={cn(
            "h-9 w-[5.5rem]",
            justPaid && "bg-paid text-on-paid hover:bg-paid",
          )}
          aria-disabled={justPaid || undefined}
          aria-label={
            justPaid
              ? `${merchant} paid`
              : `Mark ${merchant} ${formatCents(payment.amountCents)} paid`
          }
          onClick={justPaid ? undefined : markPaid}
        >
          {justPaid ? (
            <>
              <CheckIcon
                aria-hidden
                strokeWidth={2.4}
                className="animate-[pop-in_var(--motion-base)_var(--motion-ease)_both]"
              />
              Paid
            </>
          ) : (
            "Mark paid"
          )}
        </Button>
      )}
      {error && (
        <p role="alert" className="w-full text-xs font-medium text-red">
          {SAVE_FAILED}
        </p>
      )}
    </li>
  );
}
