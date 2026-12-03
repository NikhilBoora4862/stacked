import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCents, formatDueDate } from "@/lib/format";
import { isOverdue } from "@/lib/plan-payments";
import type { Payment, PaymentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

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
    <li className="py-4">
      <div className="flex items-center justify-between gap-3">
        <div className={cn(paid && "text-muted")}>
          <p className="text-[17px] font-bold">
            {formatCents(payment.amountCents)}
          </p>
          <p className="text-[13px] text-muted">
            Payment {number}, due {formatDueDate(payment.dueDate, today)}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <StatusBadge payment={payment} overdue={overdue} today={today} />
          {paid && (
            <Button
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

      {!paid && (
        <div className="mt-2 flex gap-2">
          <Button
            className="h-11 flex-1 lg:h-[38px]"
            onClick={() => onSetStatus("paid")}
          >
            Mark paid
            {which}
          </Button>
          {payment.status === "upcoming" ? (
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
