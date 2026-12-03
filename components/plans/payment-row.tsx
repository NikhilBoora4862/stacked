"use client";

import { useEffect, useRef, useState } from "react";
import { SwipeToPay } from "@/components/swipe-to-pay";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCents, formatDueDate } from "@/lib/format";
import { isOverdue } from "@/lib/plan-payments";
import type { Payment, PaymentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DrawCheck } from "@/components/draw-check";

/** How long a just-paid payment shows its green "Paid" check. */
const PAID_MOMENT_MS = 900;

export function PaymentRow({
  payment,
  number,
  today,
  onSetStatus,
}: {
  payment: Payment;
  number: number;
  today: string;
  onSetStatus: (status: PaymentStatus) => void;
}) {
  const overdue = isOverdue(payment, today);
  const paid = payment.status === "paid";
  // Extra payments: all of it (covered) or part of it (reduced) paid early.
  const covered = !!payment.coveredByExtra;
  const reduced =
    !covered &&
    payment.scheduledCents !== undefined &&
    payment.scheduledCents !== payment.amountCents;
  // Just marked paid here: the Mark paid button stays a moment as a green
  // "Paid" check, then gives way to the row's Undo (which takes focus if the
  // button had it, so keyboard users don't land on the page body).
  const [justPaid, setJustPaid] = useState(false);
  const showPaid = justPaid && paid;
  const actionRef = useRef<HTMLButtonElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!showPaid) return;
    const timer = setTimeout(() => {
      const hadFocus = document.activeElement === actionRef.current;
      setJustPaid(false);
      if (hadFocus) requestAnimationFrame(() => undoRef.current?.focus());
    }, PAID_MOMENT_MS);
    return () => clearTimeout(timer);
  }, [showPaid]);

  function markPaid() {
    setJustPaid(true);
    onSetStatus("paid");
  }
  // Every row has the same buttons, so each says which payment it's for.
  const which = (
    <span className="sr-only">
      : payment {number}, {formatCents(payment.amountCents)}
    </span>
  );

  // A paid payment needs no actions, just a compact Undo beside its badge.
  // Unpaid ones get Mark paid, plus Mark missed once the due date has passed (a
  // payment can't be missed before it's due), or Undo once marked missed.
  return (
    // Edge to edge in the card (-mx-5), so a swipe's green layer fills it.
    <li className="-mx-5">
      <SwipeToPay enabled={!paid} onPaid={markPaid}>
        <div className="px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className={cn(paid && "text-muted")}>
              <p className="text-[17px] font-bold">
                {covered ? (
                  <s>{formatCents(payment.scheduledCents ?? 0)}</s>
                ) : (
                  formatCents(payment.amountCents)
                )}
                {reduced && (
                  <span className="ml-2 text-[13px] font-medium text-muted">
                    was <s>{formatCents(payment.scheduledCents ?? 0)}</s>
                  </span>
                )}
              </p>
              <p className="text-[13px] text-muted">
                Payment {number}, due{" "}
                <span className="whitespace-nowrap tabular-nums">
                  {formatDueDate(payment.dueDate, today)}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-1">
              <StatusBadge payment={payment} overdue={overdue} today={today} />
              {/* A covered payment's Undo is the extra payment's own. */}
              {paid && !covered && (
                <Button
                  ref={undoRef}
                  variant="ghost"
                  className="-mr-3 h-11 px-3 text-[13px]"
                  aria-label={`Undo: mark payment ${number} as not paid`}
                  onClick={() => onSetStatus("upcoming")}
                >
                  Undo
                </Button>
              )}
            </div>
          </div>

          {(!paid || showPaid) && (
            <div className="mt-2 flex gap-2">
              {/* The same element before and after, so focus stays on it. */}
              <Button
                ref={actionRef}
                // Outline, not amber: Apply extra payment is the page's one
                // filled amber button.
                variant="outline"
                className={cn(
                  "h-11 flex-1 font-semibold lg:h-[38px]",
                  showPaid &&
                    "border-paid bg-paid text-on-paid hover:bg-paid",
                )}
                aria-disabled={showPaid || undefined}
                onClick={showPaid ? undefined : markPaid}
              >
                {showPaid ? (
                  <>
                    <DrawCheck />
                    Paid
                  </>
                ) : (
                  <>
                    Mark paid
                    {which}
                  </>
                )}
              </Button>
              {showPaid ? null : payment.status === "upcoming" ? (
                overdue && (
                  <Button
                    variant="outline"
                    className="h-11 flex-1 lg:h-[38px]"
                    onClick={() => onSetStatus("missed")}
                  >
                    Mark missed
                    {which}
                  </Button>
                )
              ) : (
                <Button
                  variant="outline"
                  className="h-11 flex-1 lg:h-[38px]"
                  aria-label={`Undo: mark payment ${number} as not missed`}
                  onClick={() => onSetStatus("upcoming")}
                >
                  Undo
                </Button>
              )}
            </div>
          )}
        </div>
      </SwipeToPay>
    </li>
  );
}

function StatusBadge({
  payment,
  overdue,
  today,
}: {
  payment: Payment;
  overdue: boolean;
  today: string;
}) {
  if (payment.coveredByExtra) {
    return <Badge variant="secondary">Covered by extra</Badge>;
  }
  if (payment.status === "paid") {
    return (
      <Badge variant="secondary">
        Paid{payment.paidAt ? ` ${formatDueDate(payment.paidAt, today)}` : ""}
      </Badge>
    );
  }
  if (payment.status === "missed") {
    return <Badge variant="destructive">Missed</Badge>;
  }
  if (overdue) return <Badge variant="destructive">Overdue</Badge>;
  return <Badge variant="outline">Upcoming</Badge>;
}
