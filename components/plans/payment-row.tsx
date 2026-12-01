import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCents, formatDueDate } from "@/lib/format";
import { isOverdue } from "@/lib/plan-payments";
import type { Payment, PaymentStatus } from "@/lib/types";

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

  return (
    <li className="py-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-display text-2xl leading-tight tabular-nums">
            {formatCents(payment.amountCents)}
          </p>
          <p className="text-sm text-muted-foreground">
            Payment {number} · due {formatDueDate(payment.dueDate, today)}
          </p>
        </div>
        <StatusBadge payment={payment} overdue={overdue} today={today} />
      </div>

      <div className="mt-2 flex gap-2">
        {payment.status !== "paid" && (
          <Button
            className="h-11 flex-1 text-base"
            onClick={() => onSetStatus("paid")}
          >
            Mark paid
          </Button>
        )}
        {payment.status === "upcoming" && (
          <Button
            variant="outline"
            className="h-11 flex-1 text-base"
            onClick={() => onSetStatus("missed")}
          >
            Missed
          </Button>
        )}
        {payment.status !== "upcoming" && (
          <Button
            variant="ghost"
            className="h-11 flex-1 text-base"
            onClick={() => onSetStatus("upcoming")}
          >
            Undo
          </Button>
        )}
      </div>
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
  if (overdue) return <Badge variant="destructive">Past due</Badge>;
  return <Badge variant="outline">Upcoming</Badge>;
}
