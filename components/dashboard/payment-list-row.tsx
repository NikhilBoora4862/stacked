import { CheckIcon } from "lucide-react";
import Link from "next/link";
import { ProviderDot } from "@/components/provider-colors";
import { Badge } from "@/components/ui/badge";
import type { DuePayment } from "@/lib/dashboard";
import { formatCents, formatDueDate } from "@/lib/format";
import { providerLabel } from "@/lib/plan-form";
import { cn } from "@/lib/utils";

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

  // Inside a wide list (an @container of 36rem+), the row reads like a table
  // line: store, provider, then date and amount in aligned columns.
  return (
    <li>
      <Link
        href={`/plans/view?id=${encodeURIComponent(planId)}`}
        className="flex min-h-16 items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-surface-2/40 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
      >
        <div
          className={cn(
            "min-w-0 @xl:grid @xl:flex-1 @xl:grid-cols-[minmax(0,1fr)_12rem] @xl:items-center @xl:gap-4",
            paid && "text-muted-foreground",
          )}
        >
          <p className="truncate font-bold text-xl leading-tight">
            {merchant}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground @xl:mt-0">
            <ProviderDot provider={provider} className="size-2" />
            {providerLabel(provider)}
          </p>
        </div>
        <div className="shrink-0 text-right @xl:flex @xl:flex-row-reverse @xl:items-center @xl:gap-6">
          <p
            className={cn(
              "font-medium tabular-nums @xl:w-24",
              danger && "text-destructive",
              paid && "text-muted-foreground",
            )}
          >
            {formatCents(payment.amountCents)}
          </p>
          <p
            className={cn(
              "flex items-center justify-end gap-1.5 text-sm tabular-nums @xl:w-40",
              danger ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {danger && (
              <Badge variant="destructive">
                {payment.status === "missed" ? "Missed" : "Past due"}
              </Badge>
            )}
            {paid && (
              <>
                <CheckIcon aria-hidden className="size-4" /> Paid
              </>
            )}
            {showDate
              ? formatDueDate(payment.dueDate, today)
              : tone === "default" && "Upcoming"}
          </p>
        </div>
      </Link>
    </li>
  );
}
