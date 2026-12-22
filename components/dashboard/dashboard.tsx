"use client";

import { useEffect, useRef, useState } from "react";
import { Landing } from "@/components/landing/landing";
import {
  PageBody,
  PageHeader,
  PageSkeleton,
} from "@/components/layout/page-header";
import { useMediaQuery } from "@/components/use-media-query";
import { comingUp, planProgress } from "@/lib/coming-up";
import {
  buildDashboard,
  buildStatTiles,
  owedByProvider,
} from "@/lib/dashboard";
import { isDemoMode } from "@/lib/db";
import { todayISO } from "@/lib/format";
import { useBills, useDebts, usePaySchedule, usePlans, useSubscriptions } from "@/lib/hooks";
import { upcomingPayDates } from "@/lib/schedule";
import { CheckLink } from "./check-link";
import { COMING_UP_ID, ComingUpCard } from "./coming-up-card";
import { EmptyState } from "./empty-state";
import { ImportCard } from "./import-card";
import { DueTrendCard } from "./due-trend-card";
import { LoansCard } from "./loans-card";
import { PaycheckFlowCard } from "./paycheck-flow-card";
import { PhoneDashboard } from "./phone-dashboard";
import { PlansRingsCard } from "./plans-rings-card";
import { StatTiles } from "./stat-tiles";
import { SubscriptionsCard } from "./subscriptions-card";

export function Dashboard() {
  // The one place the dashboard reads the clock; everything below gets it as a prop.
  const [today] = useState(() => todayISO());
  const plans = usePlans();
  const schedule = usePaySchedule();
  const subs = useSubscriptions();
  const debts = useDebts();
  const bills = useBills();
  // Tablet and up get the desktop layout (Tailwind's md, 48rem).
  const wide = useMediaQuery("(min-width: 48rem)");
  // Plans that were active while the dashboard was showing: one paid off
  // here keeps its ring (closed, with a check) instead of vanishing.
  const [seenActive, setSeenActive] = useState<ReadonlySet<string>>(new Set());
  useScrollToComingUp(
    plans !== undefined && schedule !== undefined && subs !== undefined,
  );
  // Whether there were plans when the data first loaded: the empty state
  // only fades in if the plans went away while the dashboard was showing.
  const [hadPlansAtLoad, setHadPlansAtLoad] = useState<boolean | null>(null);
  if (plans !== undefined && hadPlansAtLoad === null) {
    setHadPlansAtLoad(plans.length > 0);
  }

  if (
    plans === undefined ||
    schedule === undefined ||
    subs === undefined ||
    debts === undefined ||
    bills === undefined
  ) {
    return <PageSkeleton />;
  }
  const others = subs.length + debts.length + bills.length;
  if (plans.length === 0 && others === 0 && !isDemoMode()) {
    // A new visitor gets the landing page.
    return <Landing today={today} />;
  }
  if (plans.length === 0) {
    // No plans (subscriptions or loans only, or sample data with every plan
    // deleted): the plain empty state, with subscriptions beside it.
    return (
      <>
        <PageHeader title="Dashboard" hideTitleOnPhone />
        <PageBody>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(430px,100%),1fr))] items-start gap-4">
            <EmptyState reveal={hadPlansAtLoad === true} />
            <div className="flex flex-col gap-4">
              {subs.length > 0 && <SubscriptionsCard subs={subs} today={today} />}
              {debts.length + bills.length > 0 && <LoansCard debts={debts} bills={bills} today={today} />}
              <ImportCard today={today} />
            </div>
          </div>
        </PageBody>
      </>
    );
  }

  const activeIds = plans
    .filter((p) => p.payments.some((x) => x.status !== "paid"))
    .map((p) => p.plan.id);
  if (activeIds.some((id) => !seenActive.has(id))) {
    setSeenActive(new Set([...seenActive, ...activeIds]));
  }
  const progress = planProgress(plans, today, seenActive);
  const { totalOwedCents, activePlanCount } = buildDashboard(
    plans,
    today,
    schedule,
  );

  return (
    <>
      <PageHeader
        title="Dashboard"
        hideTitleOnPhone
        toolbarBeforeAdd={<CheckLink variant="toolbar" />}
      />
      <PageBody className="flex flex-col">
        {/* Under 1280px the check sits up here, not in the top bar. */}
        <CheckLink variant="body" />
        {wide ? (
          <div className="flex flex-col gap-4">
            <StatTiles tiles={buildStatTiles(plans, today, schedule, { debts, bills })} />
            <PaycheckFlowCard
              items={plans}
              schedule={schedule}
              debts={debts}
              bills={bills}
              today={today}
            />
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(430px,100%),1fr))] items-start gap-4">
              <ComingUpCard groups={comingUp(plans, today)} today={today} />
              <div className="flex flex-col gap-4">
                <DueTrendCard items={plans} today={today} />
                <PlansRingsCard plans={progress} />
                <SubscriptionsCard subs={subs} today={today} />
                <LoansCard debts={debts} bills={bills} today={today} />
                <ImportCard today={today} />
              </div>
            </div>
          </div>
        ) : (
          <PhoneDashboard
            items={plans}
            totalOwedCents={totalOwedCents}
            activePlanCount={activePlanCount}
            owed={owedByProvider(plans)}
            plans={progress}
            groups={comingUp(plans, today, {
              // What's due before payday has its own card, so the list
              // starts at the first payday.
              from: schedule ? upcomingPayDates(schedule, today, 1)[0] : today,
            })}
            schedule={schedule}
            loans={{ debts, bills }}
            flow={
              schedule && (
                <PaycheckFlowCard
                  items={plans}
                  schedule={schedule}
                  debts={debts}
                  bills={bills}
                  today={today}
                  className="mt-[18px]"
                />
              )
            }
            trend={<DueTrendCard items={plans} today={today} className="mt-[18px]" />}
            subscriptions={
              <>
                <SubscriptionsCard subs={subs} today={today} className="mt-[18px]" />
                <LoansCard debts={debts} bills={bills} today={today} className="mt-[18px]" />
                <ImportCard today={today} className="mt-[18px]" />
              </>
            }
            today={today}
          />
        )}
      </PageBody>
    </>
  );
}

/**
 * The phone's bell links to /#coming-up. The list renders after the data
 * loads, so the browser can't scroll to it on arrival; this does, once.
 */
function useScrollToComingUp(ready: boolean) {
  const done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    if (window.location.hash === `#${COMING_UP_ID}`) {
      document.getElementById(COMING_UP_ID)?.scrollIntoView();
    }
  }, [ready]);
}
