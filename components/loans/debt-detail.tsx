"use client";

import { PencilIcon } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { HoldToDelete } from "@/components/hold-to-delete";
import { useIdleOrNow } from "@/components/lazy";
import { PageBody, PageHeader, PageSkeleton } from "@/components/layout/page-header";
import { Money } from "@/components/money";
import { DebtRing } from "@/components/plan-ring";
import { BackLink } from "@/components/plans/back-link";
import { ConfirmDialog } from "@/components/plans/confirm-dialog";
import { showToast } from "@/components/toast";
import { useRecordVisit } from "@/components/use-visit";
import { Button, buttonVariants } from "@/components/ui/button";
import { useSyncsHere } from "@/components/sync/sync-store";
import { debtTypeLabel, isLoan, summarizeDebt, type DebtSummary } from "@/lib/debts";
import { formatCents, formatDueDate, formatMonthYear, formatPercent, todayISO } from "@/lib/format";
import { useDebt } from "@/lib/hooks";
import { DELETE_LOAN_FAILED, removedFrom } from "@/lib/messages";
import type { Debt, ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Fact } from "./debt-card";
import { EstimateNote } from "./estimate-note";
import { ExtraSimulator } from "./extra-simulator";
import { deleteDebtWithUndo } from "./loan-actions";
import { ScheduleTable } from "./schedule-table";

const DebtSheet = dynamic(() => import("./loan-sheets").then((m) => m.DebtSheet), { ssr: false });

/** The page of one loan or card: each one, and each visit, gets one of its own. */
export function DebtDetail() {
  const { id, key, finish } = useRecordVisit("/loans/view");
  return <DebtPage key={key} id={id} onDelete={finish} />;
}

/** One loan or card: where it stands, what paying more would do, and every payment. */
function DebtPage({ id, onDelete }: { id: string | null; onDelete: () => void }) {
  const synced = useSyncsHere();
  const live = useDebt(id);
  const [today] = useState(() => todayISO());
  // Deleting leaves at once: keep showing it while the page goes.
  const [leaving, setLeaving] = useState<Debt | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const loadSheet = useIdleOrNow(editing);
  const router = useRouter();
  const debt = live === null && leaving ? leaving : live;

  if (debt === undefined) return <PageSkeleton />;
  if (debt === null) return <NotFound />;

  const s = summarizeDebt(debt, today);

  async function handleDelete(id: string) {
    setConfirmDelete(false);
    setLeaving(debt ?? null);
    onDelete();
    router.replace("/loans");
    try {
      await deleteDebtWithUndo(id);
    } catch {
      showToast(DELETE_LOAN_FAILED);
    }
  }

  return (
    <>
      <PageHeader title={debt.name} />
      <PageBody>
        <BackLink href="/loans" label="All loans" className="mb-3" />
        <div className="lg:mt-2 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8 xl:gap-x-10">
          <Summary summary={s} today={today} />
          <div className="mt-4 flex flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">
            {!s.paidOff && <ExtraSimulator key={debt.id} debt={debt} today={today} />}
            <ScheduleTable schedule={s.schedule} today={today} />
          </div>
          <div className="mt-7 flex flex-col gap-3 lg:col-start-1 lg:row-start-2 lg:mt-4">
            <Button
              variant="outline"
              className="h-11 w-full lg:h-[38px]"
              onClick={() => setEditing(true)}
            >
              <PencilIcon strokeWidth={1.8} /> Edit {isLoan(debt) ? "loan" : "card"}
            </Button>
            <HoldToDelete
              label={isLoan(debt) ? "Delete loan" : "Delete card"}
              className="self-center"
              onHeld={() => handleDelete(debt.id)}
              onConfirmRequest={() => setConfirmDelete(true)}
            />
          </div>
        </div>
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={`Delete ${debt.name}?`}
          description={`This removes it from ${removedFrom(synced)}. You can undo it for a few seconds afterwards.`}
          confirmLabel={isLoan(debt) ? "Delete loan" : "Delete card"}
          onConfirm={() => handleDelete(debt.id)}
        />
        {loadSheet && (
          <DebtSheet
            open={editing}
            onOpenChange={setEditing}
            editing={debt}
            today={today}
            onDelete={handleDelete}
          />
        )}
      </PageBody>
    </>
  );
}

function Summary({ summary: s, today }: { summary: DebtSummary; today: ISODate }) {
  const { debt } = s;
  return (
    <section aria-label="Summary" className="surface p-5 lg:p-[22px]">
      <div className="flex items-center gap-3">
        <DebtRing name={debt.name} percentPaid={s.percentPaid} paidOff={s.paidOff} />
        <p className="min-w-0 text-sm text-muted">
          <span className="block text-[15px] font-semibold text-ink wrap-anywhere">
            {debt.lender ?? debtTypeLabel(debt.type)}
          </span>
          {debt.lender && `${debtTypeLabel(debt.type)}, `}
          {isLoan(debt) ? `${debt.aprPercent}% fixed` : `${debt.aprPercent}% APR`}
        </p>
      </div>
      <p className="mt-5 text-sm font-semibold text-muted">Balance today</p>
      <p className="mt-1 text-[34px] leading-tight font-extrabold tracking-[-0.02em]">
        <Money cents={s.balanceCents} countUp={`debt-left-${debt.id}`} />
      </p>
      <p className="text-sm text-muted">
        {s.paidOff ? "Paid off" : `${formatPercent(s.percentPaid)} paid`}
        {s.next &&
          !s.paidOff &&
          `, next ${formatCents(s.next.paymentCents)} on ${formatDueDate(s.next.date, today)}`}
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-line pt-4 text-[13px]">
        <Fact label="Monthly payment" value={formatCents(s.paymentCents)} />
        <Fact label="Payoff date" value={s.payoffDate ? formatMonthYear(s.payoffDate) : (s.note ?? "")} />
        <Fact label="Interest paid so far" value={formatCents(s.interestPaidCents)} />
        {s.payoffDate && (
          <Fact label="Interest still to pay" value={formatCents(s.interestLeftCents)} />
        )}
        <Fact label={isLoan(debt) ? "Borrowed" : "Starting balance"} value={formatCents(debt.amountCents)} />
        {s.payoffDate && (
          <Fact label="Total interest" value={formatCents(s.schedule.totalInterestCents)} />
        )}
        {isLoan(debt) && debt.escrowCents ? (
          <Fact label="Escrow in the payment" value={formatCents(debt.escrowCents)} />
        ) : null}
        {isLoan(debt) && debt.pmiCents ? (
          <Fact label="PMI in the payment" value={formatCents(debt.pmiCents)} />
        ) : null}
      </dl>
      <EstimateNote className="mt-4" />
    </section>
  );
}

function NotFound() {
  return (
    <>
      <PageHeader title="Loan" />
      <PageBody>
        <div className="surface flex flex-col items-center px-6 py-12 text-center">
          <h2 className="text-[17px] font-bold">Loan not found</h2>
          <p className="mt-1.5 text-sm text-muted">It may have been deleted.</p>
          <Link
            href="/loans"
            className={cn(buttonVariants({ variant: "outline" }), "mt-5 h-11 lg:h-[38px]")}
          >
            Back to your loans
          </Link>
        </div>
      </PageBody>
    </>
  );
}
