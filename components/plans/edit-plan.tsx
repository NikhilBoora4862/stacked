"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { navigateWithTransition } from "@/components/page-transitions";
import { useState } from "react";
import { LoadingSkeleton } from "@/components/browser-only";
import { updatePlanWithUndo } from "@/components/plan-actions";
import { usePlan } from "@/lib/hooks";
import { SAVE_FAILED } from "@/lib/messages";
import { planToFormValues } from "@/lib/plan-form";
import { editImpact } from "@/lib/plan-payments";
import type { Plan } from "@/lib/types";
import { BackLink } from "./back-link";
import { ConfirmDialog } from "./confirm-dialog";
import { PlanNotFound } from "./not-found";
import { PlanForm } from "./plan-form";

export function EditPlan() {
  const id = useSearchParams().get("id");
  const data = usePlan(id);
  const router = useRouter();
  /** A plan waiting on the user to confirm clearing statuses. */
  const [pending, setPending] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (data === undefined) return <LoadingSkeleton />;
  if (data === null) return <PlanNotFound />;

  const { plan, overrides, extras } = data;
  const viewHref = `/plans/view?id=${encodeURIComponent(plan.id)}`;

  async function save(
    next: Plan,
    clearStatuses: boolean,
    saved?: () => Promise<void>,
  ) {
    await updatePlanWithUndo(next, { clearStatuses });
    await saved?.();
    navigateWithTransition(viewHref, router);
  }

  async function handleSubmit(
    next: Plan,
    { saved }: { saved: () => Promise<void> },
  ) {
    const impact = editImpact(plan, next, overrides.length + extras.length);
    if (impact.needsConfirm) {
      setPending(next);
      return;
    }
    await save(next, !impact.keepStatuses, saved);
  }

  const cleared = overrides.length;
  const extrasNote =
    extras.length > 0
      ? `${cleared > 0 ? " It also removes" : " It removes"} ${extras.length} extra ${extras.length === 1 ? "payment" : "payments"}.`
      : "";

  return (
    <>
      <BackLink href={viewHref} label={plan.merchant} className="mb-3" />
      <PlanForm
        key={plan.id}
        initialValues={planToFormValues(plan)}
        meta={{ id: plan.id, createdAt: plan.createdAt }}
        submitLabel="Save changes"
        onSubmit={handleSubmit}
      />

      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-red">
          {error}
        </p>
      )}

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title="Clear payment history?"
        description={
          pending
            ? cleared > 0
              ? `Changing from ${plan.installmentCount} to ${pending.installmentCount} payments will clear the paid/missed status on ${cleared} ${cleared === 1 ? "payment" : "payments"}.${extrasNote}`
              : `Changing from ${plan.installmentCount} to ${pending.installmentCount} payments resets the schedule.${extrasNote}`
            : ""
        }
        confirmLabel="Clear and save"
        onConfirm={() => {
          if (!pending) return;
          save(pending, true).catch(() =>
            setError(SAVE_FAILED),
          );
        }}
      />
    </>
  );
}
