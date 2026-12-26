"use client";

import Link from "next/link";
import { ChargesTrendCard } from "./charges-trend-card";
import { TrendingUpIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { REVEAL_CLASS } from "@/components/plans/plan-list";
import { CalendarIcon, ClockIcon, PlusIcon, RepeatIcon } from "@/components/icons";
import { LoadingSkeleton } from "@/components/browser-only";
import { PLUS } from "@/components/layout/add-plan-button";
import { useIdleOrNow } from "@/components/lazy";
import { Tip } from "@/components/tip";
import { Money } from "@/components/money";
import { PresenceList } from "@/components/presence-list";
import { Tile, TileGrid } from "@/components/dashboard/stat-tiles";
import { Button } from "@/components/ui/button";
import { OrbitCardStack } from "@/components/ui/orbit-card-stack";
import { useJustBecame } from "@/components/use-just-became";
import { useVisit } from "@/components/use-visit";
import { formatCents, formatDueDate, todayISO } from "@/lib/format";
import { useSubscriptions } from "@/lib/hooks";
import {
  buildSubscriptionTiles,
  describePriceChange,
  formatPrice,
  latestPriceChange,
  renewalWhen,
  sortSubscriptions,
  trialBadge,
  trialsEndingSoon,
  upcomingRenewals,
  type Renewal,
  type SubscriptionTileKey,
} from "@/lib/subscriptions";
import type { ISODate, Subscription } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SubscriptionAvatar, SubscriptionCard } from "./subscription-card";
import { TrialQuestions } from "./trial-questions";

// The add/edit and price-change sheets (Base UI Drawer and the forms) load
// when the browser is idle, or when one opens: not in first-load JS.
const SubscriptionSheet = dynamic(
  () => import("./subscription-sheets").then((m) => m.SubscriptionSheet),
  { ssr: false },
);
const PriceChangeSheet = dynamic(
  () => import("./subscription-sheets").then((m) => m.PriceChangeSheet),
  { ssr: false },
);

/** "Import a statement": a text link, 44px tall to the touch. */
const IMPORT_LINK =
  "link-draw-host inline-flex min-h-11 items-center rounded-sm font-semibold text-ink hover:text-amber-text pointer-fine:min-h-0";

/** How far ahead "Renewing soon" looks. */
const RENEWAL_DAYS = 30;
/** How many renewals go in the fanning stack; the rest are listed. */
const STACK_SIZE = 5;

const CHIP: Record<SubscriptionTileKey, { className: string; icon: ReactNode }> = {
  monthly: {
    className: "bg-surface-2 text-ink dark:bg-active",
    icon: <RepeatIcon size={18} strokeWidth={2} />,
  },
  next: {
    className: "bg-surface-2 text-ink dark:bg-active",
    icon: <CalendarIcon size={18} strokeWidth={2} />,
  },
  trials: {
    className: "bg-amber-bg text-amber-text",
    icon: <ClockIcon size={18} strokeWidth={2} />,
  },
  prices: {
    className: "bg-amber-bg text-amber-text",
    icon: <TrendingUpIcon aria-hidden className="size-[18px]" strokeWidth={2} />,
  },
};

const TILE_HREF: Record<SubscriptionTileKey, string> = {
  monthly: "#all-subscriptions",
  next: "#renewing-soon",
  trials: "#trials-and-prices",
  prices: "#trials-and-prices",
};

export function SubscriptionsView() {
  const { key } = useVisit();
  const subs = useSubscriptions();
  const [today] = useState(() => todayISO());
  if (subs === undefined) return <LoadingSkeleton />;
  return <LoadedSubscriptions key={key} subs={subs} today={today} />;
}

function LoadedSubscriptions({ subs, today }: { subs: Subscription[]; today: ISODate }) {
  // The sheet: null = closed, "new" = Add, or the one being edited.
  const [editing, setEditing] = useState<Subscription | "new" | null>(null);
  const [pricing, setPricing] = useState<Subscription | null>(null);
  const loadSheets = useIdleOrNow(editing !== null || pricing !== null);
  const justEmptied = useJustBecame(subs.length === 0);
  const renewals = upcomingRenewals(subs, today, RENEWAL_DAYS);
  const trials = trialsEndingSoon(subs, today, RENEWAL_DAYS);
  // An empty line fades in once, when its list empties while showing.
  const noRenewals = useJustBecame(renewals.length === 0);
  const noTrials = useJustBecame(trials.length === 0);
  useOpenFromUrl(() => setEditing("new"));
  useScrollToHash(subs.length > 0);

  const sheets = (
    <>
      {/* Phones and tablets: the floating + adds a subscription here. */}
      <nav aria-label="Quick add" className="lg:hidden">
        <button
          type="button"
          aria-label="Add a subscription"
          className={PLUS}
          onClick={() => setEditing("new")}
        >
          <PlusIcon size={26} className="turn" />
          <Tip side="left">Add a subscription</Tip>
        </button>
      </nav>
      {loadSheets && (
        <>
          <SubscriptionSheet
            open={editing !== null}
            onOpenChange={(open) => !open && setEditing(null)}
            editing={editing === "new" ? null : editing}
            today={today}
          />
          <PriceChangeSheet
            subscription={pricing}
            onOpenChange={(open) => !open && setPricing(null)}
            today={today}
          />
        </>
      )}
    </>
  );

  if (subs.length === 0) {
    return (
      <>
        <div
          className={cn(
            "surface flex flex-col items-center px-6 py-12 text-center",
            justEmptied && REVEAL_CLASS,
          )}
        >
          <h2 className="text-[17px] font-bold">No subscriptions yet</h2>
          <p className="mt-1.5 max-w-sm text-sm text-muted">
            Add the streaming, apps and memberships you pay for. You&apos;ll see
            what they cost each month, what renews next, and when a free trial
            is about to start charging.
          </p>
          <Button className="mt-5 h-11 lg:h-[38px]" onClick={() => setEditing("new")}>
            <PlusIcon size={16} /> Add a subscription
          </Button>
          <p className="mt-3 text-[13px] text-muted">
            You type them in. Nothing is linked to your bank.
          </p>
          <Link href="/import" className={cn(IMPORT_LINK, "mt-1")}>
            <span className="link-draw">Import a statement</span>
          </Link>
        </div>
        {sheets}
      </>
    );
  }

  const tiles = buildSubscriptionTiles(subs, today);
  const changes = subs
    .map((s) => ({ sub: s, change: latestPriceChange(s) }))
    .filter((x) => x.change !== null)
    .sort((a, b) => (a.change!.date < b.change!.date ? 1 : -1));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Typed in by you and kept on this device. Nothing is linked to your
          bank.{" "}
          <Link href="/import" className={IMPORT_LINK}>
            <span className="link-draw">Import a statement</span>
          </Link>{" "}
          to find ones you aren&apos;t tracking.
        </p>
        <Button
          className="turn-host hidden shrink-0 gap-1.5 px-[15px] md:inline-flex"
          onClick={() => setEditing("new")}
        >
          <PlusIcon size={15} className="turn" /> Add subscription
        </Button>
      </div>

      <TrialQuestions subs={subs} today={today} />

      <TileGrid label="Subscriptions summary" compact>
        {tiles.map((t) => (
          <Tile
            key={t.key}
            href={TILE_HREF[t.key]}
            label={t.label}
            chip={CHIP[t.key]}
            context={t.context}
          >
            <Money
              cents={t.cents}
              morph={t.key === "monthly" ? "subscriptions-monthly" : undefined}
              countUp={t.key === "monthly" ? undefined : `subscriptions-${t.key}`}
            />
          </Tile>
        ))}
      </TileGrid>

      <ChargesTrendCard subs={subs} today={today} />

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(430px,100%),1fr))] items-start gap-4">
        <section
          id="renewing-soon"
          aria-labelledby="renewing-soon-title"
          className="surface scroll-mt-24 px-[22px] py-5"
        >
          <h2 id="renewing-soon-title" className="text-[17px] font-bold">
            Renewing soon
          </h2>
          <p className="mt-0.5 text-[13px] text-muted">
            The next {RENEWAL_DAYS} days,{" "}
            {formatCents(renewals.reduce((sum, r) => sum + r.amountCents, 0))} in all
          </p>
          {renewals.length === 0 ? (
            <p className={cn("mt-3.5 text-sm text-muted", noRenewals && REVEAL_CLASS)}>
              Nothing renews in the next {RENEWAL_DAYS} days.
            </p>
          ) : (
            <>
              {/* The next few as a stack that fans out on hover or tap. */}
              <OrbitCardStack
                label="Next renewals"
                className="mt-5 h-[150px]"
                items={renewals.slice(0, STACK_SIZE)}
                itemKey={(r) => `${r.subscription.id}-${r.date}`}
                itemLabel={(r) =>
                  `${r.subscription.name}, ${
                    r.afterTrial
                      ? trialBadge(r.subscription, today)!.toLowerCase()
                      : renewalWhen(r.date, today)
                  }, ${formatCents(r.amountCents)}`
                }
                renderCard={(r) => <RenewalCard renewal={r} today={today} />}
              />
              {renewals.length > STACK_SIZE && (
                <ul className="mt-3 flex flex-col">
                  {renewals.slice(STACK_SIZE).map((r) => (
                    <li
                      key={`${r.subscription.id}-${r.date}`}
                      className="flex items-center justify-between gap-3 border-t border-line py-2 text-sm first:border-t-0"
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-semibold">{r.subscription.name}</span>
                        <span className="text-muted">, {renewalWhen(r.date, today)}</span>
                      </span>
                      <span className="shrink-0 font-semibold">{formatCents(r.amountCents)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        <section
          id="trials-and-prices"
          aria-labelledby="trials-title"
          className="surface scroll-mt-24 px-[22px] py-5"
        >
          <h2 id="trials-title" className="text-[17px] font-bold">
            Free trials
          </h2>
          {trials.length === 0 ? (
            <p className={cn("mt-1.5 text-sm text-muted", noTrials && REVEAL_CLASS)}>
              No free trials end in the next {RENEWAL_DAYS} days.
            </p>
          ) : (
            <ul className="mt-2 flex flex-col">
              {trials.map((t) => (
                <li key={t.subscription.id} className="flex items-start gap-3 border-t border-line py-2.5 first:border-t-0">
                  <SubscriptionAvatar name={t.subscription.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{t.subscription.name}</p>
                    <p className="text-[13px] text-muted">
                      Then {formatPrice(t.subscription.priceCents, t.subscription.cycle)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md bg-amber-bg px-[7px] py-0.5 text-xs font-semibold text-amber-text-strong">
                    {trialBadge(t.subscription, today)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <h2 className="mt-5 text-[17px] font-bold">Price changes</h2>
          {changes.length === 0 ? (
            <p className="mt-1.5 text-sm text-muted">
              No price changes logged. Use Log price change when a bill goes up.
            </p>
          ) : (
            <ul className="mt-2 flex flex-col">
              {changes.map(({ sub, change }) => (
                <li key={sub.id} className="border-t border-line py-2.5 first:border-t-0">
                  <p className="flex justify-between gap-3 text-[15px] font-semibold">
                    <span className="truncate">{sub.name}</span>
                    <span className="shrink-0">
                      {formatCents(change!.fromCents)} to {formatCents(change!.toCents)}
                    </span>
                  </p>
                  <p
                    className={cn(
                      "text-[13px]",
                      change!.perYearCents > 0 ? "text-amber-text" : "text-muted",
                    )}
                  >
                    {describePriceChange(change!)}, since {formatDueDate(change!.date, today)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section id="all-subscriptions" aria-labelledby="all-title" className="scroll-mt-24">
        <h2 id="all-title" className="mt-2 mb-3 text-[17px] font-bold">
          All subscriptions
        </h2>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-3 md:gap-3.5">
          {/* A deleted card fades out before the grid closes up. */}
          <PresenceList items={sortSubscriptions(subs, today)} keyOf={(s) => s.id}>
            {(s, leaving) => (
              <li
                className={cn(
                  "min-w-0 transition-opacity duration-(--motion-base) ease-motion",
                  leaving && "opacity-0",
                )}
              >
                <SubscriptionCard
                  sub={s}
                  today={today}
                  onEdit={() => setEditing(s)}
                  onPriceChange={() => setPricing(s)}
                />
              </li>
            )}
          </PresenceList>
        </ul>
      </section>
      {sheets}
    </div>
  );
}

/** One card in the renewals stack. */
function RenewalCard({ renewal: r, today }: { renewal: Renewal; today: ISODate }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4 shadow-card">
      <div className="flex items-center gap-3">
        <SubscriptionAvatar name={r.subscription.name} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{r.subscription.name}</p>
          {r.afterTrial ? (
            <p className="text-[13px] font-semibold text-amber-text">
              {trialBadge(r.subscription, today)}
            </p>
          ) : (
            <p className="text-[13px] text-muted">{capitalize(renewalWhen(r.date, today))}</p>
          )}
        </div>
      </div>
      <p className="mt-3 flex items-baseline justify-between gap-2 border-t border-line pt-2.5">
        <span className="text-[13px] text-muted">{r.afterTrial ? "After the trial" : "Renews"}</span>
        <span className="text-[15px] font-bold">{formatCents(r.amountCents)}</span>
      </p>
    </div>
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** /subscriptions?add=1 (the command palette, the dashboard) opens Add. */
function useOpenFromUrl(open: () => void) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const url = new URL(window.location.href);
    if (url.searchParams.get("add") !== "1") return;
    url.searchParams.delete("add");
    window.history.replaceState(window.history.state, "", url);
    open();
  }, [open]);
}

/**
 * The bell links to /subscriptions#sub-<id>. The cards render after the data
 * loads, so the browser can't scroll there on arrival; this does, once.
 */
function useScrollToHash(ready: boolean) {
  const done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView();
  }, [ready]);
}
