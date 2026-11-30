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
}: {
  item: DuePayment;
  today: string;
  tone?: "default" | "danger";
}) {
  const { payment, merchant, provider, planId } = item;
  const danger = tone === "danger";

  return (
    <li>
      <Link
        href={`/plans/view?id=${encodeURIComponent(planId)}`}
        className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <div className="min-w-0">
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
            {formatDueDate(payment.dueDate, today)}
          </p>
        </div>
      </Link>
    </li>
  );
}
