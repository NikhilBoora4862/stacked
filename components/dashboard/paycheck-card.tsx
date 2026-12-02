import { ChevronRightIcon, WalletIcon } from "lucide-react";
import Link from "next/link";
import { CommitmentRing } from "@/components/paycheck/commitment-ring";
import { formatCents, formatPayDate } from "@/lib/format";
import { commitmentLevel } from "@/lib/paycheck";
import type { PaycheckCommitment } from "@/lib/schedule";
import type { PaySchedule } from "@/lib/types";
import { cn } from "@/lib/utils";

const cardClass =
  "surface block p-5 transition-colors hover:bg-surface-2/40 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none";

export function PaycheckHeadline({
  next,
  schedule,
  today,
  className,
}: {
  next?: PaycheckCommitment;
  schedule: PaySchedule | null;
  today: string;
  className?: string;
}) {
  if (!next || !schedule) {
    return (
      <Link
        href="/paycheck"
        className={cn(cardClass, "flex items-center gap-4", className)}
      >
        <span
          aria-hidden
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2"
        >
          <WalletIcon className="size-5 text-amber-text" />
        </span>
        <span className="flex-1">
          <span className="block font-bold text-xl leading-snug">
            How much of your next paycheck is already spoken for?
          </span>
          <span className="mt-1 block text-sm text-muted-foreground">
            Add your pay schedule
          </span>
        </span>
        <ChevronRightIcon
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground"
        />
      </Link>
    );
  }

  const level = commitmentLevel(next.percentOfPay);
  const committed = formatCents(next.committedCents);
  const pay = formatCents(schedule.netPayCents);

  return (
    // The card is a size container: in a narrow column the ring sits above
    // the sentence instead of beside it.
    <Link href="/paycheck" className={cn(cardClass, "@container", className)}>
      <div className="flex flex-col items-start gap-4 @[18rem]:flex-row @[18rem]:items-center">
        <CommitmentRing percent={next.percentOfPay} level={level} />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">
            Your next paycheck,{" "}
            <span className="whitespace-nowrap">
              {formatPayDate(next.payDate, today)}
            </span>
          </p>
          <p className="mt-1 leading-snug tabular-nums">
            {next.remainingCents >= 0 ? (
              <>
                <strong className="font-semibold">{committed}</strong> of your{" "}
                {pay} is already planned for.{" "}
                {next.remainingCents > 0 ? (
                  <>
                    <strong className="font-semibold">
                      {formatCents(next.remainingCents)}
                    </strong>{" "}
                    is still yours.
                  </>
                ) : (
                  "Nothing is left over."
                )}
              </>
            ) : (
              <>
                <strong className="font-semibold">{committed}</strong> is
                already planned against your {pay}. That&apos;s{" "}
                <strong className="font-semibold text-destructive">
                  {formatCents(-next.remainingCents)}
                </strong>{" "}
                more than this paycheck.
              </>
            )}
          </p>
          {next.overdueCents > 0 && (
            <p className="mt-1 text-sm text-muted-foreground tabular-nums">
              Includes {formatCents(next.overdueCents)} overdue.
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}
