import Link from "next/link";
import { Collapse } from "@/components/collapse";
import { Money } from "@/components/money";
import { PresenceList } from "@/components/presence-list";
import { SubscriptionAvatar } from "@/components/subscriptions/subscription-card";
import { subscriptionHref } from "@/components/layout/bell-menu";
import { formatCents } from "@/lib/format";
import {
  formatPrice,
  nextRenewal,
  renewalWhen,
  subscriptionTotals,
  trialBadge,
  trialsEndingSoon,
} from "@/lib/subscriptions";
import type { ISODate, Subscription } from "@/lib/types";
import { cn } from "@/lib/utils";

/** How far ahead the card looks for free trials ending. */
const TRIAL_DAYS = 7;

/**
 * The dashboard's subscriptions: the monthly total, the next renewal, and
 * any free trial that ends within a week. The rest is on Subscriptions.
 */
export function SubscriptionsCard({
  subs,
  today,
  className,
}: {
  subs: Subscription[];
  today: ISODate;
  className?: string;
}) {
  const totals = subscriptionTotals(subs, today);
  const next = nextRenewal(subs, today);
  const trials = trialsEndingSoon(subs, today, TRIAL_DAYS);

  return (
    <section
      aria-labelledby="subscriptions-card"
      className={cn("surface px-[22px] py-5", className)}
    >
      <div className="flex items-baseline justify-between">
        <h2 id="subscriptions-card" className="text-[17px] font-bold">
          Subscriptions
        </h2>
        <Link
          href="/subscriptions"
          // 44px tall on touch screens, without moving the text.
          className="link-draw-host -my-3.5 inline-flex min-h-11 min-w-11 items-center justify-end rounded-sm text-[13px] font-semibold text-muted hover:text-amber-text pointer-fine:my-0 pointer-fine:min-h-0 pointer-fine:min-w-0"
        >
          <span className="link-draw">{subs.length ? "See all" : "Add"}</span>
          <span className="sr-only"> subscriptions</span>
        </Link>
      </div>

      {subs.length === 0 ? (
        <p className="mt-3.5 text-sm text-muted">
          Add the streaming, apps and memberships you pay for to see what they
          cost each month.{" "}
          <Link
            href="/subscriptions?add=1"
            className="link-draw link-draw-rest rounded-sm font-semibold text-ink hover:text-amber-text"
          >
            Add a subscription
          </Link>
        </p>
      ) : (
        <>
          <p className="mt-3 text-[27px] leading-tight font-extrabold tracking-[-0.02em]">
            <Money cents={totals.monthlyCents} morph="subscriptions-monthly" />
          </p>
          <p className="text-[13px] text-muted">
            A month, {totals.billingCount} charging now
          </p>

          <ul className="mt-3 flex flex-col">
            {next && (
              <Row
                href={subscriptionHref(next.subscription.id)}
                name={next.subscription.name}
                detail={`Next renewal, ${renewalWhen(next.date, today)}`}
                amount={formatCents(next.amountCents)}
              />
            )}
            {/* A trial that's cancelled or changed collapses out. */}
            <PresenceList items={trials} keyOf={(t) => t.subscription.id}>
              {(t, leaving) => (
                <Row
                  leaving={leaving}
                  href={subscriptionHref(t.subscription.id)}
                  name={t.subscription.name}
                  detail={`Then ${formatPrice(
                    t.subscription.priceCents,
                    t.subscription.cycle,
                  )}`}
                  tag={trialBadge(t.subscription, today) ?? undefined}
                />
              )}
            </PresenceList>
          </ul>
        </>
      )}
    </section>
  );
}

function Row({
  leaving = false,
  href,
  name,
  detail,
  amount,
  tag,
}: {
  leaving?: boolean;
  href: string;
  name: string;
  detail: string;
  amount?: string;
  tag?: string;
}) {
  return (
    <li className="border-t border-line first:border-t-0">
      <Collapse open={!leaving} speed="medium">
        <Link
          href={href}
          className="lift-row -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-amber-text"
        >
          <SubscriptionAvatar name={name} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold">{name}</span>
            <span className="block text-[13px] text-muted">{detail}</span>
          </span>
          {amount && <span className="shrink-0 text-[15px] font-semibold">{amount}</span>}
          {tag && (
            <span className="shrink-0 rounded-md bg-amber-bg px-[7px] py-0.5 text-xs font-semibold text-amber-text-strong">
              {tag}
            </span>
          )}
        </Link>
      </Collapse>
    </li>
  );
}
