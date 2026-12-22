import {
  formatCents,
  formatDateRange,
  formatPayDate,
  formatPercent,
} from "@/lib/format";
import { commitmentWarning, type PaycheckRow } from "@/lib/paycheck";
import { providerLabel } from "@/lib/plan-form";
import { cn } from "@/lib/utils";
import { RollingAmount } from "@/components/rolling";
import { CommitmentBar } from "./commitment-bar";

export function PaycheckCard({
  check,
  showLoans = false,
  today,
}: {
  check: PaycheckRow;
  /** There are loans or bills: say what they take, and that the share is BNPL's. */
  showLoans?: boolean;
  today: string;
}) {
  const over = check.level === "over" || check.leftCents < 0;
  const warning = commitmentWarning(check.level);

  return (
    <li className="surface relative flex flex-col p-5 lg:p-[22px]">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h3 className="text-[17px] font-bold">
            {formatPayDate(check.payDate, today)}
          </h3>
          <p className="text-[13px] text-muted">
            Covers {formatDateRange(check.payDate, check.windowEndDate, today)}
          </p>
        </div>
        <p className="text-right">
          <span
            className={cn(
              "block text-[27px] leading-tight font-extrabold tracking-[-0.02em]",
              warning.tone === "red" && "text-red",
              warning.tone === "amber" && "text-amber-text",
            )}
          >
            {formatPercent(check.percentOfPay)}
          </span>
          <span className="text-xs text-muted">{showLoans ? "to BNPL" : "committed"}</span>
          {warning.note && (
            <span className="block text-xs font-semibold text-amber-text">
              {warning.note}
            </span>
          )}
        </p>
      </div>

      <CommitmentBar
        segments={check.byProvider}
        markerPercent={check.halfPayMarkerPercent}
        className="mt-3 mb-4"
      />
      {check.byProvider.length > 0 && (
        <p className="sr-only">
          By provider:{" "}
          {check.byProvider
            .map((s) => `${providerLabel(s.provider)} ${formatCents(s.cents)}`)
            .join(", ")}
          .
        </p>
      )}

      {/* Above the stats (not below) so the stats rows line up across a row
          of cards whether or not a card has this note. */}
      {check.overdueCents > 0 && (
        <p className="-mt-1 mb-4 text-[13px] font-semibold text-red">
          Includes {formatCents(check.overdueCents)} overdue
        </p>
      )}

      <dl
        className={cn(
          "mt-auto grid gap-2 border-t border-line pt-3 text-[13px]",
          showLoans ? "grid-cols-2" : "grid-cols-3",
        )}
      >
        <div>
          <dt className="text-muted">Take-home</dt>
          <dd className="text-[15px] font-semibold">
            {formatCents(check.netPayCents)}
          </dd>
        </div>
        <div>
          <dt className="text-muted">BNPL due</dt>
          <dd className="text-[15px] font-semibold">
            {formatCents(check.committedCents)}
          </dd>
        </div>
        {showLoans && (
          <div>
            <dt className="text-muted">Loans &amp; bills</dt>
            <dd className="text-[15px] font-semibold">
              {formatCents(check.loansDueCents)}
            </dd>
          </div>
        )}
        <div>
          <dt className="text-muted">{over ? "Short" : "Left"}</dt>
          <dd
            className={cn(
              "text-[15px] font-semibold",
              check.leftCents < 0 && "text-red",
            )}
          >
            <RollingAmount
              cents={Math.abs(check.leftCents)}
              memoryKey={`paycheck-left-${check.payDate}`}
            />
          </dd>
        </div>
      </dl>
    </li>
  );
}
