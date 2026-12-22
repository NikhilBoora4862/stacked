import Link from "next/link";
import { Money } from "@/components/money";
import { SubscriptionAvatar } from "@/components/subscriptions/subscription-card";
import { loanHref } from "@/components/loans/debt-card";
import { debtTotals, summarizeDebt } from "@/lib/debts";
import { formatCents, formatDueDate } from "@/lib/format";
import type { Bill, Debt, ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * The dashboard's loans: what's owed on them and the next payment. Small on
 * purpose, and after the plans and subscriptions. The rest is on Loans.
 */
export function LoansCard({
  debts,
  bills,
  today,
  className,
}: {
  debts: Debt[];
  bills: Bill[];
  today: ISODate;
  className?: string;
}) {
  const totals = debtTotals(debts.map((d) => summarizeDebt(d, today)));
  const { next } = totals;
  const any = debts.length + bills.length > 0;
  return (
    <section aria-labelledby="loans-card" className={cn("surface px-[22px] py-5", className)}>
      <div className="flex items-baseline justify-between">
        <h2 id="loans-card" className="text-[17px] font-bold">
          Loans
        </h2>
        <Link
          href={any ? "/loans" : "/loans?add=1"}
          // 44px tall on touch screens, without moving the text.
          className="link-draw-host -my-3.5 inline-flex min-h-11 min-w-11 items-center justify-end rounded-sm text-[13px] font-semibold text-muted hover:text-amber-text pointer-fine:my-0 pointer-fine:min-h-0 pointer-fine:min-w-0"
        >
          <span className="link-draw">{any ? "See all" : "Add"}</span>
          <span className="sr-only"> loans</span>
        </Link>
      </div>
      {debts.length === 0 ? (
        <p className="mt-3 text-sm text-muted">
          {bills.length > 0
            ? `${bills.length} ${bills.length === 1 ? "bill" : "bills"}, no loans yet.`
            : "Add a car loan, student loan or credit card to see it next to your plans."}
        </p>
      ) : (
        <>
          <p className="mt-3 text-[22px] leading-tight font-extrabold tracking-[-0.02em]">
            <Money cents={totals.owedCents} morph="loans-owed" />
          </p>
          <p className="text-[13px] text-muted">Owed on loans, apart from your plans</p>
          {next && (
            <Link
              href={loanHref(next.summary.debt.id)}
              className="lift-row -mx-2 mt-2 flex items-center gap-3 rounded-lg px-2 py-2.5 outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-amber-text"
            >
              <SubscriptionAvatar name={next.summary.debt.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{next.summary.debt.name}</span>
                <span className="block text-[13px] text-muted">
                  Next payment, {formatDueDate(next.row.date, today)}
                </span>
              </span>
              <span className="shrink-0 text-[15px] font-semibold">{formatCents(next.row.paymentCents)}</span>
            </Link>
          )}
        </>
      )}
    </section>
  );
}
