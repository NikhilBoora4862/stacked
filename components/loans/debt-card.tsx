import Link from "next/link";
import { DebtRing } from "@/components/plan-ring";
import { Badge } from "@/components/ui/badge";
import { MorphingText } from "@/components/ui/text-morph";
import { debtTypeLabel, type DebtSummary } from "@/lib/debts";
import { formatCents, formatMonthYear, formatPercent } from "@/lib/format";

export const loanHref = (id: string) => `/loans/view?id=${encodeURIComponent(id)}`;

/**
 * One loan or card: a ring for the share paid, the balance today, the
 * payment, the payoff date and the interest still to pay. The whole card
 * opens its page.
 */
export function DebtCard({ summary: s }: { summary: DebtSummary }) {
  const { debt } = s;
  return (
    <article className="surface lift relative flex h-full flex-col p-[18px]">
      <div className="flex items-center gap-3.5">
        <DebtRing name={debt.name} percentPaid={s.percentPaid} paidOff={s.paidOff} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold">
            <Link
              href={loanHref(debt.id)}
              className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-amber-text"
            >
              {debt.name}
            </Link>
          </h3>
          <p className="truncate text-[13px] text-muted">
            {debtTypeLabel(debt.type)}
            {debt.lender && `, ${debt.lender}`}
          </p>
          <p className="mt-0.5 text-[22px] leading-tight font-extrabold tracking-[-0.02em]">
            <span className="sr-only">Balance today </span>
            <MorphingText text={formatCents(s.balanceCents)} />
          </p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-line pt-3.5 text-[13px]">
        {s.paidOff ? (
          <div className="col-span-2">
            <dt className="sr-only">Status</dt>
            <dd>
              <Badge variant="secondary">Paid off</Badge>
            </dd>
          </div>
        ) : (
          <>
            <Fact label="Monthly payment" value={formatCents(s.paymentCents)} />
            {s.payoffDate ? (
              <>
                <Fact label="Payoff date" value={formatMonthYear(s.payoffDate)} />
                <Fact label="Interest still to pay" value={formatCents(s.interestLeftCents)} />
              </>
            ) : (
              <Fact label="Payoff date" value={s.note ?? "Not at this payment"} />
            )}
            <Fact label="Paid so far" value={formatPercent(s.percentPaid)} />
          </>
        )}
      </dl>
    </article>
  );
}

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted">{label}</dt>
      <dd className="text-[15px] font-semibold tabular-nums">
        <MorphingText text={value} />
      </dd>
    </div>
  );
}
