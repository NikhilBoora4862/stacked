import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatCents, formatDueDate } from "@/lib/format";
import { providerLabel } from "@/lib/plan-form";
import { isOverdue, summarizePlan } from "@/lib/plan-payments";
import type { PlanWithPayments } from "@/lib/hooks";

export function PlanCard({
  item,
  today,
}: {
  item: PlanWithPayments;
  today: string;
}) {
  const { plan, payments } = item;
  const s = summarizePlan(payments);
  const done = s.paidCount === s.totalCount;
  const overdue = payments.some(
    (p) => isOverdue(p, today) || p.status === "missed",
  );

  return (
    <Link
      href={`/plans/view?id=${encodeURIComponent(plan.id)}`}
      className="block rounded-xl border bg-card p-4 transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{plan.merchant}</p>
          <p className="text-sm text-muted-foreground">
            {providerLabel(plan.provider)}
          </p>
        </div>
        <div className="text-right">
          <p className="font-semibold tabular-nums">
            {formatCents(s.remainingCents)}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            of {formatCents(s.totalCents)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">
          {s.paidCount} of {s.totalCount} paid
        </span>
        {done ? (
          <Badge variant="secondary">Paid off</Badge>
        ) : (
          <span className="flex items-center gap-2">
            {overdue && <Badge variant="destructive">Past due</Badge>}
            {s.nextPayment && (
              <span className="tabular-nums">
                Next {formatCents(s.nextPayment.amountCents)} ·{" "}
                {formatDueDate(s.nextPayment.dueDate, today)}
              </span>
            )}
          </span>
        )}
      </div>
    </Link>
  );
}
