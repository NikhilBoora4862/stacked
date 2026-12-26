"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { navigateWithTransition } from "@/components/page-transitions";
import { useState } from "react";
import { todayISO } from "@/lib/format";
import { persistIfFirstPlan } from "@/lib/persist";
import { clearCheckDraft, loadCheckDraft } from "@/lib/check-draft";
import { clearImportPlan, loadImportPlan } from "@/lib/import-draft";
import { defaultFormValues, type PlanFormValues } from "@/lib/plan-form";
import { addPlanValues, parseCheckForm } from "@/lib/simulate";
import { addPlanOptimistic } from "@/components/plan-actions";
import { useVisit } from "@/components/use-visit";
import type { Plan } from "@/lib/types";
import { BackLink } from "./back-link";
import { PlanForm } from "./plan-form";

/**
 * What Add plan opens with: the plan from "Can I afford it?" when it was
 * opened from there (/plans/new?from=check), the one Import a statement
 * found (?from=import), otherwise the usual defaults.
 */
function startingValues(
  today: string,
  from: string | null,
): { values: PlanFormValues; from: "check" | "import" | null } {
  if (from === "import") {
    const values = loadImportPlan();
    if (values) return { values, from: "import" };
  }
  const draft = from === "check" ? loadCheckDraft() : null;
  const parsed = draft ? parseCheckForm(draft, today) : null;
  return parsed?.ok
    ? { values: addPlanValues(parsed.plan), from: "check" }
    : { values: defaultFormValues(today), from: null };
}

/** The Add plan page (and, from 768px up, where the + goes): an empty form each visit. */
export function NewPlan() {
  const { key, finish } = useVisit();
  return <AddPlan key={key} onSaved={finish} />;
}

function AddPlan({ onSaved }: { onSaved: () => void }) {
  const router = useRouter();
  // From the router, not window.location: on a client navigation the
  // address bar changes after this first renders.
  const from = useSearchParams().get("from");
  const [start] = useState(() => startingValues(todayISO(), from));
  return (
    <>
      {start.from === "check" ? (
        <BackLink href="/check" label="Can I afford it?" className="mb-3" />
      ) : start.from === "import" ? (
        <BackLink href="/import" label="Import a statement" className="mb-3" />
      ) : (
        <BackLink href="/plans" label="All plans" className="mb-3" />
      )}
      <NewPlanForm
        initialValues={start.values}
        onSaved={(plan) => {
          // The check's plan is now a real one: /check starts fresh.
          if (start.from === "check") clearCheckDraft();
          if (start.from === "import") clearImportPlan();
          onSaved();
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
