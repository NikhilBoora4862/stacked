"use client";

import { useState } from "react";
import { Collapse } from "@/components/collapse";
import { PresenceList } from "@/components/presence-list";
import { Button } from "@/components/ui/button";
import { formatDueDate } from "@/lib/format";
import { SAVE_FAILED } from "@/lib/messages";
import {
  endedTrials,
  formatPrice,
  trialQuestion,
  type TrialEnding,
} from "@/lib/subscriptions";
import type { ISODate, Subscription } from "@/lib/types";
import { SubscriptionAvatar } from "./subscription-card";
import { cancelTrialWithUndo, keepTrialWithUndo } from "./subscription-actions";

/**
 * At the top of Subscriptions, once a free trial's end date has passed:
 * "Did you cancel Disney+?" with Kept it (a regular subscription at the
 * price after the trial) and Cancelled (marked cancelled). Asked once per
 * trial: an answer makes it not a trial any more, so the question goes
 * (Undo brings it back). The bell links here (#ask-<id>).
 */
export function TrialQuestions({ subs, today }: { subs: Subscription[]; today: ISODate }) {
  const ended = endedTrials(subs, today);
  return (
    <ul aria-label="Free trials that ended" className="flex flex-col empty:hidden">
      <PresenceList items={ended} keyOf={(t) => t.subscription.id}>
        {(t, leaving) => (
          <li>
            <Collapse open={!leaving} speed="medium">
              <div className="pb-4">
                <TrialQuestion trial={t} today={today} />
              </div>
            </Collapse>
          </li>
        )}
      </PresenceList>
    </ul>
  );
}

function TrialQuestion({ trial, today }: { trial: TrialEnding; today: ISODate }) {
  const { subscription: sub, endDate } = trial;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const titleId = `ask-${sub.id}-title`;

  async function answer(action: (id: string) => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await action(sub.id);
    } catch {
      setError(SAVE_FAILED);
      setBusy(false);
    }
  }

  return (
    <section
      id={`ask-${sub.id}`}
      aria-labelledby={titleId}
      className="surface scroll-mt-24 p-5"
    >
      <div className="flex items-start gap-3">
        <SubscriptionAvatar name={sub.name} />
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-[15px] font-semibold wrap-anywhere">
            {trialQuestion(sub)}
          </h2>
          <p className="text-[13px] text-muted">
            The free trial ended {formatDueDate(endDate, today)}. Kept, it&apos;s{" "}
            {formatPrice(sub.priceAfterTrial ?? sub.priceCents, sub.cycle)} from then.
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:flex">
        <Button
          variant="outline"
          className="h-11 lg:h-[38px]"
          disabled={busy}
          onClick={() => answer(keepTrialWithUndo)}
        >
          Kept it
        </Button>
        <Button
          variant="outline"
          className="h-11 lg:h-[38px]"
          disabled={busy}
          onClick={() => answer(cancelTrialWithUndo)}
        >
          Cancelled
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[13px] font-medium text-red">
          {error}
        </p>
      )}
    </section>
  );
}
