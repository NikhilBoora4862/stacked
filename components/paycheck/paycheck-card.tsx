import {
  formatCents,
  formatDateRange,
  formatPayDate,
  formatPercent,
} from "@/lib/format";
import type { PaycheckRow } from "@/lib/paycheck";
import { cn } from "@/lib/utils";
import { CommitmentBar } from "./commitment-bar";

export function PaycheckCard({
  check,
  today,
}: {
  check: PaycheckRow;
  today: string;
}) {
  const over = check.level === "over";

  return (
    <li className="surface flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl leading-tight">
            {formatPayDate(check.payDate, today)}
          </h2>
          <p className="text-sm text-muted-foreground">
            Covers {formatDateRange(check.payDate, check.windowEndDate, today)}
          </p>
        </div>
        <p className="text-right">
          <span
            className={cn(
              "block font-display text-4xl leading-none tabular-nums",
              over && "text-destructive",
            )}
          >
            {formatPercent(check.percentOfPay)}
          </span>
          <span className="text-xs text-muted-foreground">committed</span>
        </p>
      </div>

      <CommitmentBar
        percent={check.percentOfPay}
        level={check.level}
        className="mt-3 mb-4"
      />

      {/* Above the stats (not below) so the stats rows line up across a row
          of cards whether or not a card has this note. */}
      {check.overdueCents > 0 && (
        <p className="-mt-1 mb-4 text-sm font-medium text-destructive tabular-nums">
          Includes {formatCents(check.overdueCents)} overdue
        </p>
      )}

      <dl className="mt-auto grid grid-cols-3 gap-2 border-t pt-3 text-sm">
        <div>
          <dt className="text-muted-foreground">Take-home</dt>
          <dd className="font-medium tabular-nums">
            {formatCents(check.netPayCents)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">BNPL due</dt>
          <dd className="font-medium tabular-nums">
            {formatCents(check.committedCents)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{over ? "Short" : "Left"}</dt>
          <dd
            className={cn(
              "font-medium tabular-nums",
              over && check.remainingCents < 0 && "text-destructive",
            )}
          >
            {formatCents(Math.abs(check.remainingCents))}
          </dd>
        </div>
      </dl>
    </li>
  );
}
