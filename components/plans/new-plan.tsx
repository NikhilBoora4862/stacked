"use client";

import { useRouter } from "next/navigation";
import { navigateWithTransition } from "@/components/page-transitions";
import { useState } from "react";
import { todayISO } from "@/lib/format";
import { persistIfFirstPlan } from "@/lib/persist";
import { defaultFormValues } from "@/lib/plan-form";
import { addPlanOptimistic } from "@/components/plan-actions";
import type { Plan } from "@/lib/types";
import { BackLink } from "./back-link";
import { PlanForm } from "./plan-form";

/** The Add plan page (and, from 768px up, where the + goes). */
export function NewPlan() {
  const router = useRouter();
  return (
    <>
      <BackLink href="/plans" label="All plans" className="mb-3" />
      <NewPlanForm
        onSaved={(plan) =>
          navigateWithTransition(
            `/plans/view?id=${encodeURIComponent(plan.id)}`,
            router,
          )
        }
      />
    </>
  );
}

/** The new-plan form, saved to this device; shared by the page and the phone sheet. */
export function NewPlanForm({ onSaved }: { onSaved: (plan: Plan) => void }) {
  const [meta] = useState(() => ({
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  }));
  return (
    <PlanForm
      initialValues={defaultFormValues(todayISO())}
      meta={meta}
      submitLabel="Save plan"
      onSubmit={async (plan, { saved }) => {
        await addPlanOptimistic(plan);
        // First real plan: ask the browser to keep the data (silent, once).
        void persistIfFirstPlan();
        await saved();
        onSaved(plan);
      }}
    />
  );
}
