import { CheckIcon } from "lucide-react";
import Link from "next/link";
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

  return (
    <li>
      <Link
        href={`/plans/view?id=${encodeURIComponent(planId)}`}
        className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <div className={cn("min-w-0", paid && "text-muted-foreground")}>
          <p className="truncate font-medium">{merchant}</p>
          <p className="text-sm text-muted-foreground">
            {providerLabel(provider)}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p
            className={cn(
              "font-semibold tabular-nums",
              danger && "text-destructive",
              paid && "text-muted-foreground",
            )}
          >
            {formatCents(payment.amountCents)}
          </p>
          <p
            className={cn(
              "flex items-center justify-end gap-1.5 text-sm tabular-nums",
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
