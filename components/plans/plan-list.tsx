"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LoadingSkeleton } from "@/components/browser-only";
import { PlusIcon } from "@/components/icons";
import { SearchFieldWithQuery } from "@/components/layout/search-field";
import { buttonVariants } from "@/components/ui/button";
import { useJustBecame } from "@/components/use-just-became";
import { todayISO } from "@/lib/format";
import { usePlans, type PlanWithPayments } from "@/lib/hooks";
import {
  filterPlans,
  inPlanTab,
  parsePlanTab,
  planTabCounts,
  sortPlansForList,
  staggerStep,
  type PlanTab,
} from "@/lib/plan-payments";
import { cn } from "@/lib/utils";
import { PlanCard } from "./plan-card";
import { PlanTabs } from "./plan-tabs";

/** Fades an empty state up 8px into place (only when `on`). */
export const REVEAL_CLASS =
  "animate-[fade-up_var(--motion-base)_var(--motion-ease)_both]";

export function PlanList() {
  const plans = usePlans();
  if (plans === undefined) return <LoadingSkeleton />;
  return <LoadedPlanList plans={plans} />;
}

const EMPTY_TAB: Record<PlanTab, { title: string; text: string }> = {
  upcoming: {
    title: "Nothing left to pay",
    text: "Every plan is paid off. Plans you add show up here.",
  },
  paid: {
    title: "No paid-off plans yet",
    text: "Plans move here once every payment is paid.",
  },
  overdue: {
    title: "Nothing overdue",
    text: "Every payment due so far is paid.",
  },
};

function LoadedPlanList({ plans }: { plans: PlanWithPayments[] }) {
  const params = useSearchParams();
  const query = (params.get("q") ?? "").trim();
  const tab = parsePlanTab(params.get("show"));
  const [today] = useState(() => todayISO());
  // Emptied while showing (the last plan deleted): reveal the empty state.
  const justEmptied = useJustBecame(plans.length === 0);
  // The filter (tab or search) changed while showing: rows stagger in.
  const filter = `${tab}|${query}`;
  const [seen, setSeen] = useState({ filter, changes: 0 });
  if (seen.filter !== filter) setSeen({ filter, changes: seen.changes + 1 });
  const filterChanged = seen.changes > 0;

  if (plans.length === 0) {
    return (
      <EmptyState reveal={justEmptied} title="No plans yet">
        <p className="mt-1.5 max-w-xs text-sm text-muted">
          Add your Afterpay, Klarna, Affirm, or other Buy Now, Pay Later plans
          to see every payment in one place.
        </p>
        <Link
          href="/plans/new"
          className={cn(buttonVariants(), "mt-5 h-11 lg:h-[38px]")}
        >
          <PlusIcon size={16} /> Add your first plan
        </Link>
      </EmptyState>
    );
  }

  const searched = filterPlans(sortPlansForList(plans, today), query);
  const counts = planTabCounts(searched, today);
  const shown = searched.filter((i) => inPlanTab(i.payments, tab, today));

  return (
    <>
      {/* Phones search from the top row; desktop searches here. */}
      <SearchFieldWithQuery
        id="search"
        variant="page"
        autoFocusOnHash
        className="mb-4 hidden max-w-md lg:block"
      />
      {query && searched.length > 0 && (
        <p
          role="status"
          className="mb-4 flex flex-wrap items-baseline gap-x-3 text-sm text-muted"
        >
          <span>
            {searched.length}{" "}
            {searched.length === 1 ? "plan matches" : "plans match"}{" "}
            <span className="font-semibold text-ink">“{query}”</span>
          </span>
          <Link
            href={tab === "upcoming" ? "/plans" : `/plans?show=${tab}`}
            className="relative after:absolute after:-inset-x-1 after:-inset-y-3.5 rounded-sm font-semibold text-ink underline underline-offset-2 hover:text-amber-text"
          >
            Clear search
          </Link>
        </p>
      )}
      {/* No matches: an empty state with one way out. */}
      {query && searched.length === 0 ? (
        <EmptyState
          key={filter}
          reveal={filterChanged}
          title={<span role="status">No plans match “{query}”</span>}
        >
          <p className="mt-1.5 max-w-xs text-sm text-muted">
            Search looks at store and provider names.
          </p>
          <Link
            href={tab === "upcoming" ? "/plans" : `/plans?show=${tab}`}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "mt-5 h-11 lg:h-[38px]",
            )}
          >
            Clear search
          </Link>
        </EmptyState>
      ) : (
        <>
          <PlanTabs current={tab} counts={counts} query={query} />
          {shown.length === 0 ? (
            <EmptyState
              key={filter}
              reveal={filterChanged}
              title={EMPTY_TAB[tab].title}
            >
              <p className="mt-1.5 max-w-xs text-sm text-muted">
                {EMPTY_TAB[tab].text}
              </p>
            </EmptyState>
          ) : (
            /* As many columns as fit with cards at least 300px (a list on
               phones). Overdue plans first, then soonest next payment,
               paid-off plans last. A new key on each filter change replays
               the stagger: rows 50ms apart, at most 8 steps. */
            <ul
              key={filter}
              // Top-aligned: an expanded schedule doesn't stretch its row.
              className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] items-start gap-3 md:gap-3.5"
            >
              {shown.map((item, i) => (
                <li
                  key={item.plan.id}
                  className={cn(
                    "min-w-0",
                    filterChanged &&
                      "animate-[fade-up_var(--motion-base)_var(--motion-ease)_both]",
                  )}
                  style={
                    filterChanged
                      ? {
                          animationDelay: `calc(var(--motion-stagger-tight) * ${staggerStep(i)})`,
                        }
                      : undefined
                  }
                >
                  <PlanCard item={item} today={today} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

function EmptyState({
  title,
  reveal,
  children,
}: {
  title: ReactNode;
  reveal: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "surface-quiet flex flex-col items-center px-6 py-12 text-center",
        reveal && REVEAL_CLASS,
      )}
    >
      <h2 className="text-[17px] font-bold wrap-anywhere">{title}</h2>
      {children}
    </div>
  );
}
