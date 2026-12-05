import { Disclosure } from "@/components/disclosure";
import { PlanLink } from "@/components/plan-link";
import { StoreAvatar } from "@/components/store-avatar";
import { Badge } from "@/components/ui/badge";
import { HoverTransition } from "@/components/ui/hover-transition";
import { MorphingText } from "@/components/ui/text-morph";
import { formatCents, formatDueDate } from "@/lib/format";
import type { PlanWithPayments } from "@/lib/hooks";
import { providerLabel } from "@/lib/plan-form";
import {
  isOverdue,
  lastPaymentLine,
  needsAttention,
  payoff,
  payoffTimeliness,
  summarizePlan,
} from "@/lib/plan-payments";
import type { Payment } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * One plan in the list. The whole card opens the plan (a stretched link on
 * the store name); Show schedule expands the payments in place. On desktop
 * the card lifts (the shared .lift: 3px and a stronger edge on hover or
 * keyboard focus, 98% while pressed), and "2 of 4 paid" wipes over to
 * "Last payment Dec 19" (Hover Transition).
 */
export function PlanCard({
  item,
  today,
}: {
  item: PlanWithPayments;
  today: string;
}) {
  const { plan, payments } = item;
  const s = summarizePlan(payments);
  const done = s.paidCount === s.totalCount;
  const paidOff = payoff(payments);
  const late = needsAttention(payments, today);
  // The next unpaid payment is already late: say so, as the dashboard does.
  const nextLate =
    s.nextPayment !== undefined &&
    (isOverdue(s.nextPayment, today) || s.nextPayment.status === "missed");

  return (
    <div data-morph-scope className="surface lift hover-wipe-host relative flex flex-col p-[18px]">
      <div className="mb-4 flex items-center gap-3">
        <StoreAvatar
          merchant={plan.merchant}
          provider={plan.provider}
          className="size-[38px] rounded-lg text-sm font-bold"
          morph
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">
            <PlanLink
              href={`/plans/view?id=${encodeURIComponent(plan.id)}`}
              className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-amber"
            >
              {plan.merchant}
            </PlanLink>
          </p>
          <p className="truncate text-[13px] text-muted">
            {providerLabel(plan.provider)}
          </p>
        </div>
        {/* Top-aligned so the amount shares the store name's baseline. */}
        <div className="shrink-0 self-start text-right">
          <p className="text-[15px] font-bold">
            <span data-morph="amount" className="inline-block">
              <MorphingText text={formatCents(s.remainingCents)} />
            </span>
          </p>
          <p className="text-xs text-muted">of {formatCents(s.totalCents)}</p>
        </div>
      </div>

      {/* Wraps when narrow. */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-line pt-3 text-[13px]">
        {paidOff ? (
          <span className="text-muted">
            {`${formatCents(paidOff.totalCents)}, ${payoffTimeliness(paidOff).toLowerCase()}`}
          </span>
        ) : (
          // On a desktop hover, the count wipes over to when it ends.
          <HoverTransition
            className="text-muted"
            hover={lastPaymentLine(payments, today)}
          >
            {s.paidCount} of {s.totalCount} paid
            <span className="sr-only">, {lastPaymentLine(payments, today)}</span>
          </HoverTransition>
        )}
        {done ? (
          <Badge variant="secondary">Paid off</Badge>
        ) : (
          <span className="flex flex-wrap items-center gap-2">
            {/* The tag is for a late payment that isn't the next one;
                otherwise the line below already says it. */}
            {late && !nextLate && <Badge variant="destructive">Overdue</Badge>}
            {s.nextPayment &&
              (nextLate ? (
                <span className="text-red">
                  <span className="font-semibold">
                    {formatCents(s.nextPayment.amountCents)}
                  </span>{" "}
                  overdue since{" "}
                  <span className="whitespace-nowrap">
                    {formatDueDate(s.nextPayment.dueDate, today)}
                  </span>
                </span>
              ) : (
                <span>
                  Next{" "}
                  <span className="font-semibold">
                    {formatCents(s.nextPayment.amountCents)}
                  </span>{" "}
                  on{" "}
                  <span className="whitespace-nowrap">
                    {formatDueDate(s.nextPayment.dueDate, today)}
                  </span>
                </span>
              ))}
          </span>
        )}
      </div>

      {/* Above the stretched link, so it toggles instead of opening the plan. */}
      <Disclosure
        className="relative z-10 -mb-2 mt-1"
        buttonClassName="text-[13px] text-muted hover:text-ink"
        label={(open) => (
          <>
            {open ? "Hide schedule" : "Show schedule"}
            <span className="sr-only"> for {plan.merchant}</span>
          </>
        )}
      >
        {/* One grid, each row a subgrid: the date column fits the longest
            date this plan shows, and no date wraps. */}
        <ul className="grid grid-cols-[max-content_minmax(0,1fr)_auto_auto] gap-x-2 gap-y-1.5 pb-2 text-[13px]">
          {payments.map((p, i) => (
            <ScheduleLine key={p.id} payment={p} number={i + 1} today={today} />
          ))}
        </ul>
      </Disclosure>
    </div>
  );
}

function ScheduleLine({
  payment,
  number,
  today,
}: {
  payment: Payment;
  number: number;
  today: string;
}) {
  const paid = payment.status === "paid";
  const late = isOverdue(payment, today) || payment.status === "missed";
  const status = payment.coveredByExtra
    ? "Covered"
    : paid
      ? "Paid"
      : payment.status === "missed"
        ? "Missed"
        : late
          ? "Overdue"
          : "Upcoming";
  return (
    <li className="col-span-4 grid grid-cols-subgrid items-center">
      <span
        className={cn(
          "whitespace-nowrap tabular-nums",
          paid ? "text-muted" : "text-ink",
        )}
      >
        {number}. {formatDueDate(payment.dueDate, today)}
      </span>
      <span aria-hidden />
      <span
        className={cn(
          "text-right font-semibold whitespace-nowrap tabular-nums",
          paid && "text-muted",
          payment.coveredByExtra && "line-through decoration-1",
        )}
      >
        {formatCents(
          payment.coveredByExtra
            ? (payment.scheduledCents ?? 0)
            : payment.amountCents,
        )}
      </span>
      <span
        className={cn(
          "min-w-[4.5rem] text-right",
          late && !paid ? "font-medium text-red" : "text-muted",
        )}
      >
        {status}
      </span>
    </li>
  );
}
