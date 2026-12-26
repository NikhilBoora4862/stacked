"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LoadingSkeleton } from "@/components/browser-only";
import { LoansIcon, PlusIcon } from "@/components/icons";
import { PLUS } from "@/components/layout/add-plan-button";
import { useIdleOrNow } from "@/components/lazy";
import { PresenceList } from "@/components/presence-list";
import { Tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import { useVisit } from "@/components/use-visit";
import { sortDebts, summarizeDebt } from "@/lib/debts";
import { todayISO } from "@/lib/format";
import { useBills, useDebts, usePlans, type PlanWithPayments } from "@/lib/hooks";
import type { Bill, Debt, ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { BillsSection } from "./bills-section";
import { DebtCard } from "./debt-card";
import { EstimateNote } from "./estimate-note";
import { StatTilesLoans } from "./loan-tiles";
import { PayoffPlanner } from "./payoff-planner";

const DebtSheet = dynamic(() => import("./loan-sheets").then((m) => m.DebtSheet), { ssr: false });
const BillSheet = dynamic(() => import("./loan-sheets").then((m) => m.BillSheet), { ssr: false });

export function LoansView() {
  const { key } = useVisit();
  const debts = useDebts();
  const bills = useBills();
  const plans = usePlans();
  const [today] = useState(() => todayISO());
  if (debts === undefined || bills === undefined || plans === undefined) return <LoadingSkeleton />;
  return <LoadedLoans key={key} debts={debts} bills={bills} plans={plans} today={today} />;
}

function LoadedLoans({
  debts,
  bills,
  plans,
  today,
}: {
  debts: Debt[];
  bills: Bill[];
  plans: PlanWithPayments[];
  today: ISODate;
}) {
  const [addingDebt, setAddingDebt] = useState(false);
  // null = closed, "new" = Add, or the one being edited.
  const [billSheet, setBillSheet] = useState<Bill | "new" | null>(null);
  const loadSheets = useIdleOrNow(addingDebt || billSheet !== null);
  useOpenFromUrl((what) => (what === "bill" ? setBillSheet("new") : setAddingDebt(true)));

  const summaries = sortDebts(debts.map((d) => summarizeDebt(d, today)));

  return (
    <div className="flex flex-col gap-4">
      {debts.length === 0 ? (
        <Empty
          title="No loans yet"
          action={
            <Button className="mt-5 h-11 lg:h-[38px]" onClick={() => setAddingDebt(true)}>
              <PlusIcon size={16} /> Add a loan or card
            </Button>
          }
        >
          Add a mortgage, a car, student or personal loan, or a credit card.
          You&apos;ll see the balance today, when it&apos;s paid off, and what a
          little extra each month would change.
        </Empty>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted">
              Typed in by you and kept on this device. Nothing is linked to your
              lender.
            </p>
            <Button
              className="turn-host hidden shrink-0 gap-1.5 px-[15px] md:inline-flex"
              onClick={() => setAddingDebt(true)}
            >
              <PlusIcon size={15} className="turn" /> Add a loan or card
            </Button>
          </div>
          <StatTilesLoans debts={summaries} bills={bills} today={today} />
          <section id="debts" aria-labelledby="debts-title" className="scroll-mt-24">
            <h2 id="debts-title" className="mt-2 mb-3 text-[17px] font-bold">
              Loans and cards
            </h2>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-3 md:gap-3.5">
              <PresenceList items={summaries} keyOf={(s) => s.debt.id}>
                {(s, leaving) => (
                  <li
                    className={cn(
                      "min-w-0 transition-opacity duration-(--motion-base) ease-motion",
                      leaving && "opacity-0",
                    )}
                  >
                    <DebtCard summary={s} />
                  </li>
                )}
              </PresenceList>
            </ul>
            <EstimateNote className="mt-3" />
          </section>
          <PayoffPlanner debts={debts} plans={plans} today={today} />
        </>
      )}

      <BillsSection
        bills={bills}
        today={today}
        onAdd={() => setBillSheet("new")}
        onEdit={setBillSheet}
      />

      {/* Phones and tablets: the floating + adds a loan here. */}
      <nav aria-label="Quick add" className="lg:hidden">
        <button
          type="button"
          aria-label="Add a loan or card"
          className={PLUS}
          onClick={() => setAddingDebt(true)}
        >
          <PlusIcon size={26} className="turn" />
          <Tip side="left">Add a loan or card</Tip>
        </button>
      </nav>
      {loadSheets && (
        <>
          <DebtSheet open={addingDebt} onOpenChange={setAddingDebt} editing={null} today={today} />
          <BillSheet
            open={billSheet !== null}
            onOpenChange={(open) => !open && setBillSheet(null)}
            editing={billSheet === "new" ? null : billSheet}
            today={today}
          />
        </>
      )}
    </div>
  );
}

function Empty({ title, action, children }: { title: string; action: ReactNode; children: ReactNode }) {
  return (
    <div className="surface flex flex-col items-center px-6 py-12 text-center">
      <LoansIcon size={28} className="mb-3 text-muted" />
      <h2 className="text-[17px] font-bold">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-muted">{children}</p>
      {action}
      <p className="mt-3 text-[13px] text-muted">
        You type them in. Nothing is linked to your lender.
      </p>
    </div>
  );
}

/** /loans?add=1 or ?add=bill (the command palette, the dashboard) opens Add. */
function useOpenFromUrl(open: (what: "loan" | "bill") => void) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const url = new URL(window.location.href);
    const add = url.searchParams.get("add");
    if (add !== "1" && add !== "bill") return;
    url.searchParams.delete("add");
    window.history.replaceState(window.history.state, "", url);
    open(add === "bill" ? "bill" : "loan");
  }, [open]);
}
