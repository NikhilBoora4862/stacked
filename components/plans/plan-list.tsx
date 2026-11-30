"use client";

import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { AddPlanFab } from "@/components/add-plan-fab";
import { LoadingSkeleton } from "@/components/browser-only";
import { buttonVariants } from "@/components/ui/button";
import { usePlans } from "@/lib/hooks";
import { todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PlanCard } from "./plan-card";

export function PlanList() {
  const plans = usePlans();
  if (plans === undefined) return <LoadingSkeleton />;

  if (plans.length === 0) {
    return (
      <div className="flex flex-col items-center px-4 py-16 text-center">
        <h1 className="text-xl font-semibold">No plans yet</h1>
        <p className="mt-2 max-w-xs text-sm text-muted-foreground">
          Add your Afterpay, Klarna, Affirm, or other Buy Now, Pay Later plans
          to see every payment in one place.
        </p>
        <Link
          href="/plans/new"
          className={cn(buttonVariants(), "mt-6 h-11 px-5 text-base")}
        >
          <PlusIcon /> Add your first plan
        </Link>
      </div>
    );
  }

  const today = todayISO();

  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">Your plans</h1>
      <ul className="space-y-3">
        {plans.map((item) => (
          <li key={item.plan.id}>
            <PlanCard item={item} today={today} />
          </li>
        ))}
      </ul>

      <AddPlanFab />
    </>
  );
}
