"use client";

import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { LoadingSkeleton } from "@/components/browser-only";
import { buttonVariants } from "@/components/ui/button";
import { usePlans } from "@/lib/hooks";
import { todayISO } from "@/lib/format";
import { sortPlansForList } from "@/lib/plan-payments";
import { cn } from "@/lib/utils";
import { PlanCard } from "./plan-card";

export function PlanList() {
  const plans = usePlans();
  if (plans === undefined) return <LoadingSkeleton />;

  if (plans.length === 0) {
    return (
      <div className="flex flex-col items-center px-4 py-16 text-center">
        <h2 className="text-2xl leading-tight font-bold">No plans yet</h2>
        <p className="mt-3 max-w-xs text-muted-foreground">
          Add your Afterpay, Klarna, Affirm, or other Buy Now, Pay Later plans
          to see every payment in one place.
        </p>
        <Link
          href="/plans/new"
          className={cn(buttonVariants(), "mt-8 h-12 px-6 text-base")}
        >
          <PlusIcon /> Add your first plan
        </Link>
      </div>
    );
  }

  const today = todayISO();
  const sorted = sortPlansForList(plans, today);

  return (
    <>
      {/* Phone: a list. Tablet: 2 columns. Laptop and up: 3. Past-due plans
          first, then soonest next payment, paid-off plans last. */}
      <ul className="grid gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3 lg:gap-5">
        {sorted.map((item) => (
          <li key={item.plan.id} className="min-w-0">
            <PlanCard item={item} today={today} />
          </li>
        ))}
      </ul>
    </>
  );
}
