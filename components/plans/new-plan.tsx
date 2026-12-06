"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { navigateWithTransition } from "@/components/page-transitions";
import { useState } from "react";
import { todayISO } from "@/lib/format";
import { persistIfFirstPlan } from "@/lib/persist";
import { clearCheckDraft, loadCheckDraft } from "@/lib/check-draft";
import { defaultFormValues, type PlanFormValues } from "@/lib/plan-form";
import { addPlanValues, parseCheckForm } from "@/lib/simulate";
import { addPlanOptimistic } from "@/components/plan-actions";
import type { Plan } from "@/lib/types";
import { BackLink } from "./back-link";
import { PlanForm } from "./plan-form";

/**
 * What Add plan opens with: the plan from "Can I afford it?" when it was
 * opened from there (/plans/new?from=check), otherwise the usual defaults.
 */
function startingValues(
  today: string,
  fromCheck: boolean,
): { values: PlanFormValues; fromCheck: boolean } {
  const draft = fromCheck ? loadCheckDraft() : null;
  const parsed = draft ? parseCheckForm(draft, today) : null;
  return parsed?.ok
    ? { values: addPlanValues(parsed.plan), fromCheck: true }
    : { values: defaultFormValues(today), fromCheck: false };
}

/** The Add plan page (and, from 768px up, where the + goes). */
export function NewPlan() {
  const router = useRouter();
  // From the router, not window.location: on a client navigation the
  // address bar changes after this first renders.
  const fromCheck = useSearchParams().get("from") === "check";
  const [start] = useState(() => startingValues(todayISO(), fromCheck));
  return (
    <>
      {start.fromCheck ? (
        <BackLink href="/check" label="Can I afford it?" className="mb-3" />
      ) : (
        <BackLink href="/plans" label="All plans" className="mb-3" />
      )}
      <NewPlanForm
        initialValues={start.values}
        onSaved={(plan) => {
          // The check's plan is now a real one: /check starts fresh.
          if (start.fromCheck) clearCheckDraft();
          navigateWithTransition(
            `/plans/view?id=${encodeURIComponent(plan.id)}`,
            router,
          );
        }}
      />
    </>
  );
}

/** The new-plan form, saved to this device; shared by the page and the phone sheet. */
export function NewPlanForm({
  initialValues,
  onSaved,
}: {
  initialValues?: PlanFormValues;
  onSaved: (plan: Plan) => void;
}) {
  const [meta] = useState(() => ({
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  }));
  return (
    <PlanForm
      initialValues={initialValues ?? defaultFormValues(todayISO())}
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
