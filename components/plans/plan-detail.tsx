"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { LoadingSkeleton } from "@/components/browser-only";
import { Button, buttonVariants } from "@/components/ui/button";
import { usePlan } from "@/lib/hooks";
import { formatCents, formatDueDate, todayISO } from "@/lib/format";
import { PLAN_TYPES, providerLabel } from "@/lib/plan-form";
import { summarizePlan } from "@/lib/plan-payments";
import { deletePlan, setPaymentStatus } from "@/lib/repo";
import { generateSchedule } from "@/lib/schedule";
import type { PaymentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { BackLink } from "./back-link";
import { ConfirmDialog } from "./confirm-dialog";
import { PlanNotFound } from "./not-found";
import { PaymentRow } from "./payment-row";

export function PlanDetail() {
  const id = useSearchParams().get("id");
  const data = usePlan(id);
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (data === undefined) return <LoadingSkeleton />;
  if (data === null) return <PlanNotFound />;

  const { plan, payments } = data;
  const today = todayISO();
  const s = summarizePlan(payments);
  const interest = generateSchedule(plan).totalInterestCents;
  const planTypeLabel = PLAN_TYPES.find((t) => t.value === plan.planType)?.label;

  async function handleSetStatus(index: number, status: PaymentStatus) {
    setError(null);
    try {
      await setPaymentStatus(plan.id, index, status);
    } catch {
      setError("Couldn't save that change. Your browser may be blocking storage.");
    }
  }

  async function handleDelete() {
    try {
      await deletePlan(plan.id);
      router.replace("/plans");
    } catch {
      setError("Couldn't delete this plan. Please try again.");
    }
  }

  return (
    <>
      <BackLink href="/plans" label="All plans" />

      <section className="mt-2 rounded-xl border bg-card p-4">
        <h1 className="text-xl font-semibold">{plan.merchant}</h1>
        <p className="text-sm text-muted-foreground">
          {providerLabel(plan.provider)} · {planTypeLabel}
          {plan.planType === "monthly" && ` · ${plan.aprPercent ?? 0}% APR`}
        </p>

        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <Stat label="Remaining" value={formatCents(s.remainingCents)} />
          <Stat label="Paid" value={`${s.paidCount} of ${s.totalCount}`} />
          <Stat label="Purchase" value={formatCents(plan.purchaseCents)} />
          <Stat
            label={interest > 0 ? "Interest" : "Bought on"}
            value={
              interest > 0
                ? formatCents(interest)
                : formatDueDate(plan.startDate, today)
            }
          />
        </dl>
        {plan.notes && (
          <p className="mt-3 text-sm whitespace-pre-wrap text-muted-foreground">
            {plan.notes}
          </p>
        )}
      </section>

      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <h2 className="mt-6 text-base font-semibold">Payments</h2>
      <ul className="divide-y">
        {payments.map((payment, index) => (
          <PaymentRow
            key={payment.id}
            payment={payment}
            number={index + 1}
            today={today}
            onSetStatus={(status) => handleSetStatus(index, status)}
          />
        ))}
      </ul>

      <div className="mt-6 flex gap-2">
        <Link
          href={`/plans/edit?id=${encodeURIComponent(plan.id)}`}
          className={cn(
            buttonVariants({ variant: "outline" }),
            "h-11 flex-1 text-base",
          )}
        >
          <PencilIcon /> Edit
        </Link>
        <Button
          variant="destructive"
          className="h-11 flex-1 text-base"
          onClick={() => setConfirmDelete(true)}
        >
          <Trash2Icon /> Delete
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${plan.merchant}?`}
        description="This removes the plan and its payment history from this device. It can't be undone."
        confirmLabel="Delete plan"
        onConfirm={handleDelete}
      />
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}
