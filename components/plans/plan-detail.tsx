"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { ProviderDot } from "@/components/provider-colors";
import { PageBody, PageHeader, PageSkeleton } from "@/components/layout/page-header";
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

  if (data === undefined) return <PageSkeleton />;
  if (data === null) {
    return (
      <>
        <PageHeader title="Plan" />
        <PageBody>
          <PlanNotFound />
        </PageBody>
      </>
    );
  }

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
      <PageHeader title={plan.merchant} />
      <PageBody>
      <BackLink href="/plans" label="All plans" className="mb-3" />

      {/*
       * Phone and tablet: summary, payments, then actions. Laptop and up: the
       * summary and actions on the left, the payment schedule on the right
       * (grid placement; the DOM keeps the phone order).
       */}
      <div className="lg:mt-2 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-8 xl:gap-x-10">
        <section className="surface mt-2 p-5 lg:col-start-1 lg:row-start-1 lg:mt-0 lg:p-6">
          <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
            <ProviderDot provider={plan.provider} className="size-2" />
            {providerLabel(plan.provider)} · {planTypeLabel}
            {plan.planType === "monthly" && ` · ${plan.aprPercent ?? 0}% APR`}
          </p>

          <p className="mt-5 text-sm text-muted-foreground">Still to pay</p>
          <p className="font-bold text-5xl leading-none tabular-nums">
            {formatCents(s.remainingCents)}
          </p>

          <dl className="mt-5 grid grid-cols-3 gap-3 border-t pt-4 text-sm">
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
          <p
            role="alert"
            className="mt-3 text-sm text-destructive lg:col-start-1 lg:row-start-2"
          >
            {error}
          </p>
        )}

        <section
          aria-labelledby="payments"
          className="lg:col-start-2 lg:row-span-3 lg:row-start-1"
        >
          <h2
            id="payments"
            className="mt-8 mb-3 font-bold text-3xl leading-tight lg:mt-0"
          >
            Payments
          </h2>
          <ul className="surface divide-y px-5">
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
        </section>

        <div className="mt-8 flex gap-2 lg:col-start-1 lg:row-start-3 lg:mt-4">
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
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${plan.merchant}?`}
        description="This removes the plan and its payment history from this device. It can't be undone."
        confirmLabel="Delete plan"
        onConfirm={handleDelete}
      />
      </PageBody>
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
