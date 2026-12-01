"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { LoadingSkeleton } from "@/components/browser-only";
import { usePlan } from "@/lib/hooks";
import { planToFormValues } from "@/lib/plan-form";
import { editImpact } from "@/lib/plan-payments";
import { updatePlan } from "@/lib/repo";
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

  const { plan, overrides } = data;
  const viewHref = `/plans/view?id=${encodeURIComponent(plan.id)}`;

  async function save(next: Plan, clearStatuses: boolean) {
    await updatePlan(next, { clearStatuses });
    router.push(viewHref);
  }

  async function handleSubmit(next: Plan) {
    const impact = editImpact(plan, next, overrides.length);
    if (impact.needsConfirm) {
      setPending(next);
      return;
    }
    await save(next, !impact.keepStatuses);
  }

  const cleared = overrides.length;

  return (
    <>
      <BackLink href={viewHref} label={plan.merchant} />
      <h1 className="mt-2 mb-5 font-display text-4xl leading-tight lg:mb-8 lg:text-5xl">Edit plan</h1>
      <PlanForm
        key={plan.id}
        initialValues={planToFormValues(plan)}
        meta={{ id: plan.id, createdAt: plan.createdAt }}
        submitLabel="Save changes"
        onSubmit={handleSubmit}
      />

      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title="Clear payment history?"
        description={
          pending
            ? `Changing from ${plan.installmentCount} to ${pending.installmentCount} payments will clear the paid/missed status on ${cleared} ${cleared === 1 ? "payment" : "payments"}.`
            : ""
        }
        confirmLabel="Clear and save"
        onConfirm={() => {
          if (!pending) return;
          save(pending, true).catch(() =>
            setError("Couldn't save. Your browser may be blocking storage."),
          );
        }}
      />
    </>
  );
}
