import Link from "next/link";
import { StoreAvatar } from "@/components/store-avatar";
import { Badge } from "@/components/ui/badge";
import { formatCents, formatDueDate } from "@/lib/format";
import type { PlanWithPayments } from "@/lib/hooks";
import { providerLabel } from "@/lib/plan-form";
import {
  needsAttention,
  payoff,
  payoffTimeliness,
  summarizePlan,
} from "@/lib/plan-payments";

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
  const paidOff = payoff(payments);
  const late = needsAttention(payments, today);

  return (
    <Link
      href={`/plans/view?id=${encodeURIComponent(plan.id)}`}
      className="surface flex h-full flex-col p-[18px] transition-colors hover:border-line-2"
    >
      <div className="mb-4 flex items-center gap-3">
        <StoreAvatar
          merchant={plan.merchant}
          provider={plan.provider}
          className="size-[38px] rounded-xl text-sm font-bold"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{plan.merchant}</p>
          <p className="truncate text-[13px] text-muted">
            {providerLabel(plan.provider)}
          </p>
        </div>
        {/* Top-aligned so the amount shares the store name's baseline. */}
        <div className="shrink-0 self-start text-right">
          <p className="text-[15px] font-bold">
            {formatCents(s.remainingCents)}
          </p>
          <p className="text-xs text-muted">of {formatCents(s.totalCents)}</p>
        </div>
      </div>

      {/* mt-auto keeps footers lined up across a row of cards; wraps when narrow. */}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-line pt-3 text-[13px]">
        <span className="text-muted">
          {paidOff
            ? `${formatCents(paidOff.totalCents)}, ${payoffTimeliness(paidOff).toLowerCase()}`
            : `${s.paidCount} of ${s.totalCount} paid`}
        </span>
        {done ? (
          <Badge variant="secondary">Paid off</Badge>
        ) : (
          <span className="flex flex-wrap items-center gap-2">
            {late && <Badge variant="destructive">Overdue</Badge>}
            {s.nextPayment && (
              <span>
                Next{" "}
                <span className="font-semibold">
                  {formatCents(s.nextPayment.amountCents)}
                </span>{" "}
                on {formatDueDate(s.nextPayment.dueDate, today)}
              </span>
            )}
          </span>
        )}
      </div>
    </Link>
  );
}
