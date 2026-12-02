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
import { usePaySchedule, usePlans } from "@/lib/hooks";
import { upcomingPayDates } from "@/lib/schedule";
import { COMING_UP_ID, ComingUpCard } from "./coming-up-card";
import { EmptyState } from "./empty-state";
import { PaycheckFlowCard } from "./paycheck-flow-card";
import { PhoneDashboard } from "./phone-dashboard";
import { PlansRingsCard } from "./plans-rings-card";
import { StatTiles } from "./stat-tiles";

export function Dashboard() {
  // The one place the dashboard reads the clock; everything below gets it as a prop.
  const [today] = useState(() => todayISO());
  const plans = usePlans();
  const schedule = usePaySchedule();
  // Tablet and up get the desktop layout (Tailwind's md, 48rem).
  const wide = useMediaQuery("(min-width: 48rem)");
  useScrollToComingUp(plans !== undefined && schedule !== undefined);

  if (plans === undefined || schedule === undefined) return <PageSkeleton />;
  if (plans.length === 0 && !isDemoMode()) {
    // A new visitor gets the landing page.
    return <Landing today={today} />;
  }
  if (plans.length === 0) {
    // In demo mode with every plan deleted: the plain empty state.
    return (
      <>
        <PageHeader title="Dashboard" hideTitleOnPhone />
        <PageBody>
          <EmptyState />
        </PageBody>
      </>
    );
  }

  const progress = planProgress(plans, today);
  const { totalOwedCents, activePlanCount } = buildDashboard(
    plans,
    today,
    schedule,
  );

  return (
    <>
      <PageHeader title="Dashboard" hideTitleOnPhone />
      <PageBody>
        {wide ? (
          <div className="flex flex-col gap-4">
            <StatTiles tiles={buildStatTiles(plans, today, schedule)} />
            <PaycheckFlowCard items={plans} schedule={schedule} today={today} />
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(430px,100%),1fr))] items-start gap-4">
              <ComingUpCard groups={comingUp(plans, today)} today={today} />
              <PlansRingsCard plans={progress} />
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
