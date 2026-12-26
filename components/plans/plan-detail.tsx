"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckIcon, PencilIcon } from "lucide-react";
import { Disclosure } from "@/components/disclosure";
import { HoldToDelete } from "@/components/hold-to-delete";
import { Money } from "@/components/money";
import { changePaymentStatus, deletePlanWithUndo } from "@/components/plan-actions";
import { PlanRing } from "@/components/plan-ring";
import { showToast } from "@/components/toast";
import { useJustBecame } from "@/components/use-just-became";
import { useRecordVisit } from "@/components/use-visit";
import { PageBody, PageHeader, PageSkeleton } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { useSyncsHere } from "@/components/sync/sync-store";
import { extraPaidCents } from "@/lib/extra-payment";
import { usePlan, type PlanWithPayments } from "@/lib/hooks";
import { formatCents, formatDueDate, todayISO } from "@/lib/format";
import { PLAN_TYPES, providerLabel } from "@/lib/plan-form";
import {
  needsAttention,
  payoff,
  payoffTimeliness,
  summarizePlan,
} from "@/lib/plan-payments";
import { DELETE_FAILED, removedFrom, SAVE_FAILED } from "@/lib/messages";
import { generateSchedule } from "@/lib/schedule";
import type { Payment, PaymentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { BackLink } from "./back-link";
import { ConfirmDialog } from "./confirm-dialog";
import { PlanNotFound } from "./not-found";
import { ExtraPayment } from "./extra-payment";
import { PaymentRow } from "./payment-row";

/** The plan page: each plan, and each visit, gets one of its own. */
export function PlanDetail() {
  const { id, key, finish } = useRecordVisit("/plans/view");
  return <PlanPage key={key} id={id} onDelete={finish} />;
}

function PlanPage({ id, onDelete }: { id: string | null; onDelete: () => void }) {
  const synced = useSyncsHere();
  const live = usePlan(id);
  // Deleting leaves at once (the delete is optimistic): keep showing the
  // plan as it was while the page goes, instead of "plan not found".
  const [leaving, setLeaving] = useState<PlanWithPayments | null>(null);
  const data = live === null && leaving ? leaving : live;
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
      await changePaymentStatus(plan.id, index, status);
    } catch {
      setError(SAVE_FAILED);
    }
  }

  async function handleDelete() {
    // The plan leaves the lists now; the write follows. If it fails, the
    // plan comes back and a toast says so (this page is gone by then).
    setConfirmDelete(false);
    setLeaving(data ?? null);
    onDelete();
    router.replace("/plans");
    try {
      await deletePlanWithUndo(plan.id);
    } catch {
      showToast(DELETE_FAILED);
    }
  }

  return (
    <>
      <PageHeader title={plan.merchant} />
      <PageBody>
      <BackLink href="/plans" label="All plans" className="mb-3" />

      {/*
       * Phone and tablet: summary, payments, Extra payment, then actions.
       * Laptop and up: the summary, Extra payment and actions on the left,
       * the payment schedule on the right (grid placement; the DOM keeps the
       * phone order).
       */}
      <div className="lg:mt-2 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-[auto_auto_auto_1fr] lg:items-start lg:gap-x-8 xl:gap-x-10">
        <section className="surface mt-1 p-5 lg:col-start-1 lg:row-start-1 lg:mt-0 lg:p-[22px]">
          <div className="flex items-center gap-3">
            {/* The plan's progress ring: it animates as payments are marked
                paid. */}
            <PlanRing
              merchant={plan.merchant}
              provider={plan.provider}
              paidCount={s.paidCount}
              count={s.totalCount}
              late={needsAttention(payments, today)}
              variant="card"
              morph="target"
            />
            <p className="min-w-0 text-sm text-muted">
              <span className="block text-[15px] font-semibold text-ink">
                {providerLabel(plan.provider)}
              </span>
              {planTypeLabel}
              {plan.planType === "monthly" && `, ${plan.aprPercent ?? 0}% APR`}
            </p>
          </div>

          <PlanTotal planId={plan.id} payments={payments} />

          <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4 text-[13px]">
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
          <PaymentDetails
            data={data}
            interest={interest}
            planTypeLabel={planTypeLabel}
            today={today}
          />
          {plan.notes && (
            <p className="mt-4 text-sm whitespace-pre-wrap text-muted wrap-anywhere">
              {plan.notes}
            </p>
          )}
        </section>

        {error && (
          <p
            role="alert"
            className="mt-3 text-sm font-medium text-red lg:col-start-1 lg:row-start-2"
          >
            {error}
          </p>
        )}

        <section
          aria-labelledby="payments"
          className="lg:col-start-2 lg:row-span-4 lg:row-start-1"
        >
          <h2
            id="payments"
            className="mt-7 mb-3 text-[17px] font-bold lg:mt-0"
          >
            Payments
          </h2>
          <ul className="surface divide-y divide-line overflow-hidden px-5">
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

        {/* Below the plan card on laptops; after the payments on phones. */}
        <div className="mt-7 lg:col-start-1 lg:row-start-3 lg:mt-4">
          <ExtraPayment planId={plan.id} payments={payments} today={today} />
        </div>

        {/* Edit is the plan's main action, full width. Delete sits on its own
            row below as a small red text button, well away from it. (Apply
            extra payment is the page's one amber button, so Edit is
            outline.) */}
        <div className="mt-7 flex flex-col gap-3 lg:col-start-1 lg:row-start-4 lg:mt-4">
          <Link
            href={`/plans/edit?id=${encodeURIComponent(plan.id)}`}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "h-11 w-full lg:h-[38px]",
            )}
          >
            <PencilIcon strokeWidth={1.8} /> Edit plan
          </Link>
          <HoldToDelete
            label="Delete plan"
            className="self-center"
            onHeld={handleDelete}
            onConfirmRequest={() => setConfirmDelete(true)}
          />
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${plan.merchant}?`}
        description={`This removes the plan and its payment history from ${removedFrom(synced)}. You can undo it for a few seconds afterwards.`}
        confirmLabel="Delete plan"
        onConfirm={handleDelete}
      />
      </PageBody>
    </>
  );
}

/**
 * What's still to pay, counting down as payments are marked paid. Once
 * every payment is paid: "Paid off", the total, and whether it was all on
 * time.
 */
function PlanTotal({
  planId,
  payments,
}: {
  planId: string;
  payments: Payment[];
}) {
  const done = payoff(payments);
  const justPaidOff = useJustBecame(done !== null);
  if (done) {
    return (
      <>
        <p
          className={cn(
            "mt-5 flex items-center gap-1.5 text-sm font-semibold text-paid",
            justPaidOff &&
              "enter-pop",
          )}
        >
          <CheckIcon aria-hidden className="size-4" strokeWidth={2.4} />
          Paid off
        </p>
        <p className="mt-1 text-[34px] leading-tight font-extrabold tracking-[-0.02em]">
          <span data-morph-target="amount" className="inline-block">
            <Money cents={done.totalCents} />
          </span>
        </p>
        <p className="text-sm text-muted">
          {done.count} {done.count === 1 ? "payment" : "payments"},{" "}
          {lowerFirst(payoffTimeliness(done))}
        </p>
      </>
    );
  }
  return (
    <>
      <p className="mt-5 text-sm font-semibold text-muted">Still to pay</p>
      <p className="mt-1 text-[34px] leading-tight font-extrabold tracking-[-0.02em]">
        <span data-morph-target="amount" className="inline-block">
          <Money
            cents={summarizePlan(payments).remainingCents}
            countUp={`plan-left-${planId}`}
          />
        </span>
      </p>
    </>
  );
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="text-[15px] font-semibold">{value}</dd>
    </div>
  );
}

/** The plan's terms, folded away under "Payment details". */
function PaymentDetails({
  data,
  interest,
  planTypeLabel,
  today,
}: {
  data: PlanWithPayments;
  interest: number;
  planTypeLabel: string | undefined;
  today: string;
}) {
  const { plan, payments, extras } = data;
  const s = summarizePlan(payments);
  const extra = extraPaidCents(extras);
  const rows: [string, string][] = [
    ["Plan type", planTypeLabel ?? plan.planType],
    ["Payments", String(plan.installmentCount)],
    ...(plan.planType === "pay_in_4"
      ? [
          [
            "First payment",
            plan.firstPaymentAtPurchase ? "At checkout" : "Two weeks after",
          ] as [string, string],
        ]
      : []),
    ...(plan.planType === "monthly"
      ? [["APR", `${plan.aprPercent ?? 0}%`] as [string, string]]
      : []),
    ["Purchase", formatCents(plan.purchaseCents)],
    ["Interest", formatCents(interest)],
    ["Total scheduled", formatCents(s.totalCents)],
    ...(extra > 0
      ? [["Paid extra", formatCents(extra)] as [string, string]]
      : []),
    ["Bought on", formatDueDate(plan.startDate, today)],
  ];
  return (
    <Disclosure
      className="mt-3 border-t border-line pt-1"
      label={() => "Payment details"}
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 pt-1 pb-1 text-[13px]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </Disclosure>
  );
}
