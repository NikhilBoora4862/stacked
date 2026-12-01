import Link from "next/link";
import { ProviderDot } from "@/components/provider-colors";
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
      className="surface flex h-full flex-col p-5 transition-colors hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-2xl leading-tight">
            {plan.merchant}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <ProviderDot provider={plan.provider} className="size-2" />
            {providerLabel(plan.provider)}
          </p>
        </div>
        <div className="text-right">
          <p className="font-medium tabular-nums">
            {formatCents(s.remainingCents)}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            of {formatCents(s.totalCents)}
          </p>
        </div>
      </div>

      {/* mt-auto keeps footers lined up across a row of cards; wraps when narrow. */}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t pt-3 text-sm">
        <span className="text-muted-foreground">
          {s.paidCount} of {s.totalCount} paid
        </span>
        {done ? (
          <Badge variant="secondary">Paid off</Badge>
        ) : (
          <span className="flex flex-wrap items-center gap-2">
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
