"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { todayISO } from "@/lib/format";
import { defaultFormValues } from "@/lib/plan-form";
import { addPlan } from "@/lib/repo";
import { BackLink } from "./back-link";
import { PlanForm } from "./plan-form";

export function NewPlan() {
  const router = useRouter();
  const [meta] = useState(() => ({
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  }));

  return (
    <>
      <BackLink href="/plans" label="All plans" />
      <h1 className="mt-2 mb-5 font-display text-4xl leading-tight lg:mb-8 lg:text-5xl">Add a plan</h1>
      <PlanForm
        initialValues={defaultFormValues(todayISO())}
        meta={meta}
        submitLabel="Save plan"
        onSubmit={async (plan) => {
          await addPlan(plan);
          router.push(`/plans/view?id=${encodeURIComponent(plan.id)}`);
        }}
      />
    </>
  );
}
