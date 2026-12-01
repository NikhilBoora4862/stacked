import { ChevronRightIcon, WalletIcon } from "lucide-react";
import Link from "next/link";
import { CommitmentBar } from "@/components/paycheck/commitment-bar";
import { formatCents, formatPayDate, formatPercent } from "@/lib/format";
import { commitmentLevel } from "@/lib/paycheck";
import type { PaycheckCommitment } from "@/lib/schedule";
import type { PaySchedule } from "@/lib/types";
import { cn } from "@/lib/utils";

const cardClass =
  "block rounded-xl border bg-card p-5 transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

export function PaycheckHeadline({
  next,
  schedule,
  today,
}: {
  next?: PaycheckCommitment;
  schedule: PaySchedule | null;
  today: string;
}) {
  if (!next || !schedule) {
    return (
      <Link
        href="/paycheck"
        className={cn(cardClass, "flex items-center gap-3")}
      >
        <WalletIcon
          aria-hidden
          className="size-5 shrink-0 text-muted-foreground"
        />
        <span className="flex-1 text-sm">
          <span className="block font-medium">
            How much of your next paycheck is already spoken for?
          </span>
          <span className="text-muted-foreground">Add your pay schedule</span>
        </span>
        <ChevronRightIcon
          aria-hidden
          className="size-4 text-muted-foreground"
        />
      </Link>
    );
  }

  const level = commitmentLevel(next.percentOfPay);

  return (
    <Link href="/paycheck" className={cardClass}>
      <p className="text-lg leading-snug">
        <span
          className={cn(
            "text-3xl font-semibold tabular-nums",
            level === "over" && "text-destructive",
          )}
        >
          {formatPercent(next.percentOfPay)}
        </span>{" "}
        of your next paycheck is already committed
      </p>
      <CommitmentBar
        percent={next.percentOfPay}
        level={level}
        className="mt-3"
      />
      <p className="mt-2 flex items-center justify-between text-sm text-muted-foreground tabular-nums">
        <span>
          {formatCents(next.committedCents)} of{" "}
          {formatCents(schedule.netPayCents)} ·{" "}
          {formatPayDate(next.payDate, today)}
        </span>
        <ChevronRightIcon aria-hidden className="size-4" />
      </p>
    </Link>
  );
}
