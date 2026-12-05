"use client";

import { TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { useState } from "react";
import { Collapse } from "@/components/collapse";
import { Button } from "@/components/ui/button";
import { MorphingText } from "@/components/ui/text-morph";
import { formatCents, formatDueDate } from "@/lib/format";
import { SAVE_FAILED } from "@/lib/messages";
import {
  categoryLabel,
  cyclePhrase,
  describePriceChange,
  latestPriceChange,
  subscriptionState,
} from "@/lib/subscriptions";
import type { ISODate, Subscription } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  cancelSubscriptionWithUndo,
  resumeSubscriptionWithUndo,
} from "./subscription-actions";

/** The subscription's first letter on a quiet chip, like a store avatar. */
export function SubscriptionAvatar({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-[38px] shrink-0 place-items-center rounded-lg bg-surface-2 text-sm font-bold text-ink dark:bg-active",
        className,
      )}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/**
 * One subscription: its price, when it renews (or that it's a trial,
 * paused or cancelled), the last price change, and what you can do: edit
 * it, log a new price, or mark it cancelled (with Undo).
 */
export function SubscriptionCard({
  sub,
  today,
  onEdit,
  onPriceChange,
}: {
  sub: Subscription;
  today: ISODate;
  onEdit: () => void;
  onPriceChange: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const change = latestPriceChange(sub);
  const state = subscriptionState(sub, today);
  const stopped = sub.status === "paused" || sub.status === "cancelled";

  async function run(action: (id: string) => Promise<void>) {
    setError(null);
    try {
      await action(sub.id);
    } catch {
      setError(SAVE_FAILED);
    }
  }

  return (
    <article
      id={`sub-${sub.id}`}
      aria-labelledby={`sub-${sub.id}-name`}
      className="surface lift flex h-full scroll-mt-24 flex-col p-5"
    >
      <div className="flex items-start gap-3">
        <SubscriptionAvatar name={sub.name} className={cn(stopped && "opacity-60")} />
        <div className="min-w-0 flex-1">
          <h3 id={`sub-${sub.id}-name`} className="text-[15px] font-semibold wrap-anywhere">
            {sub.name}
          </h3>
          <p className="text-[13px] text-muted">{categoryLabel(sub.category)}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className={cn("text-[15px] font-bold", stopped && "text-muted")}>
            <MorphingText text={formatCents(sub.priceCents)} />
          </p>
          <p className="text-[13px] text-muted">{cyclePhrase(sub.cycle)}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line pt-3 text-[13px]">
        <span className="flex items-center gap-2">
          {state.tag && (
            <span
              className={cn(
                "rounded-md px-[7px] py-0.5 text-xs font-semibold",
                state.tag === "Trial"
                  ? "bg-amber-bg text-amber-text-strong"
                  : "bg-surface-2 text-muted dark:bg-active",
              )}
            >
              {state.tag}
            </span>
          )}
          <MorphingText
            text={state.text}
            className={state.tag === "Trial" ? "font-semibold" : "text-muted"}
          />
        </span>
        {state.aside && <MorphingText text={state.aside} className="text-muted" />}
      </div>

      {/* A logged price change opens its line (and Undo closes it). */}
      <Collapse open={change !== null}>
        {change && (
          <p
            className={cn(
              "flex items-center gap-1.5 pt-2 text-[13px]",
              change.perYearCents > 0 ? "text-amber-text" : "text-muted",
            )}
          >
            {change.perYearCents > 0 ? (
              <TrendingUpIcon aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
            ) : (
              <TrendingDownIcon aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
            )}
            <MorphingText
              text={`${describePriceChange(change)}, since ${formatDueDate(change.date, today)}`}
            />
          </p>
        )}
      </Collapse>

      {sub.notes && (
        <p className="mt-2 line-clamp-2 text-[13px] text-muted wrap-anywhere">{sub.notes}</p>
      )}

      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <Button variant="outline" size="sm" className="h-11 lg:h-8" onClick={onEdit}>
          Edit<span className="sr-only"> {sub.name}</span>
        </Button>
        {!stopped && (
          <Button variant="outline" size="sm" className="h-11 lg:h-8" onClick={onPriceChange}>
            Log price change<span className="sr-only">: {sub.name}</span>
          </Button>
        )}
        {stopped ? (
          <Button
            variant="outline"
            size="sm"
            className="h-11 lg:h-8"
            onClick={() => run(resumeSubscriptionWithUndo)}
          >
            Mark active<span className="sr-only">: {sub.name}</span>
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="h-11 lg:h-8"
            onClick={() => run(cancelSubscriptionWithUndo)}
          >
            Mark cancelled<span className="sr-only">: {sub.name}</span>
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[13px] font-medium text-red">
          {error}
        </p>
      )}
    </article>
  );
}
