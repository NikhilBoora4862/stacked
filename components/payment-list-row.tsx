import { CheckIcon } from "lucide-react";
import Link from "next/link";
import { StoreAvatar } from "@/components/store-avatar";
import { Badge } from "@/components/ui/badge";
import type { DuePayment } from "@/lib/dashboard";
import { formatCents, formatDueDate } from "@/lib/format";
import { providerLabel } from "@/lib/plan-form";
import { cn } from "@/lib/utils";

/**
 * One payment in a list (calendar day, paycheck page): the store's avatar,
 * store and provider, then the amount with its date or status. The whole row
 * links to the plan.
 */
export function PaymentListRow({
  item,
  today,
  tone = "default",
  showDate = true,
}: {
  item: DuePayment;
  today: string;
  tone?: "default" | "danger" | "paid";
  showDate?: boolean;
}) {
  const { payment, merchant, provider, planId } = item;
  const danger = tone === "danger";
  const paid = tone === "paid";

  return (
    <li>
      <Link
        href={`/plans/view?id=${encodeURIComponent(planId)}`}
        className="flex min-h-16 items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-2/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
      >
        <StoreAvatar
          merchant={merchant}
          provider={provider}
          className={cn(
            "size-[38px] rounded-xl text-sm font-bold",
            paid && "opacity-60",
          )}
        />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block truncate text-[15px] font-semibold",
              paid && "text-muted",
            )}
          >
            {merchant}
          </span>
          <span className="block truncate text-[13px] text-muted">
            {providerLabel(provider)}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span
            className={cn(
              "block text-[15px] font-semibold",
              danger && "text-red",
              paid && "text-muted",
            )}
          >
            {formatCents(payment.amountCents)}
          </span>
          <span
            className={cn(
              "flex items-center justify-end gap-1.5 text-[13px]",
              danger ? "text-red" : "text-muted",
            )}
          >
            {danger && (
              <Badge variant="destructive">
                {payment.status === "missed" ? "Missed" : "Past due"}
              </Badge>
            )}
            {paid && (
              <>
                <CheckIcon aria-hidden className="size-3.5" strokeWidth={2} />{" "}
                Paid
              </>
            )}
            {showDate
              ? formatDueDate(payment.dueDate, today)
              : tone === "default" && "Upcoming"}
          </span>
        </span>
      </Link>
    </li>
  );
}
