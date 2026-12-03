"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LoadingSkeleton } from "@/components/browser-only";
import { PlusIcon } from "@/components/icons";
import { SearchFieldWithQuery } from "@/components/layout/search-field";
import { buttonVariants } from "@/components/ui/button";
import { todayISO } from "@/lib/format";
import { usePlans } from "@/lib/hooks";
import { filterPlans, sortPlansForList } from "@/lib/plan-payments";
import { cn } from "@/lib/utils";
import { PlanCard } from "./plan-card";

export function PlanList() {
  const plans = usePlans();
  const query = (useSearchParams().get("q") ?? "").trim();
  if (plans === undefined) return <LoadingSkeleton />;

  if (plans.length === 0) {
    return (
      <div className="surface flex flex-col items-center px-6 py-12 text-center">
        <h2 className="text-[17px] font-bold">No plans yet</h2>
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
      </div>
    );
  }

  const today = todayISO();
  const sorted = filterPlans(sortPlansForList(plans, today), query);

  return (
    <>
      {/* Phones search from the top row; desktop searches here. */}
      <SearchFieldWithQuery
        id="search"
        variant="page"
        autoFocusOnHash
        className="mb-4 hidden max-w-md lg:block"
      />
      {query && sorted.length > 0 && (
        <p
          role="status"
          className="mb-4 flex flex-wrap items-baseline gap-x-3 text-sm text-muted"
        >
          <span>
            {sorted.length} {sorted.length === 1 ? "plan matches" : "plans match"}{" "}
            <span className="font-semibold text-ink">“{query}”</span>
          </span>
          <Link
            href="/plans"
            className="relative after:absolute after:-inset-x-1 after:-inset-y-3.5 rounded-sm font-semibold text-ink underline underline-offset-2 hover:text-amber-text"
          >
            Clear search
          </Link>
        </p>
      )}
      {/* No matches: an empty state with one way out. */}
      {query && sorted.length === 0 && (
        <div className="surface flex flex-col items-center px-6 py-12 text-center">
          <h2 role="status" className="text-[17px] font-bold wrap-anywhere">
            No plans match “{query}”
          </h2>
          <p className="mt-1.5 max-w-xs text-sm text-muted">
            Search looks at store and provider names.
          </p>
          <Link
            href="/plans"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "mt-5 h-11 lg:h-[38px]",
            )}
          >
            Clear search
          </Link>
        </div>
      )}
      {/* As many columns as fit with cards at least 300px (a list on
          phones). Overdue plans first, then soonest next payment, paid-off
          plans last. */}
      {sorted.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-3 md:gap-3.5">
          {sorted.map((item) => (
            <li key={item.plan.id} className="min-w-0">
              <PlanCard item={item} today={today} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
