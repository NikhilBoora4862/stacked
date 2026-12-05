"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { CheckIcon, EllipsisIcon, PencilIcon, PlusIcon } from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { Collapse } from "@/components/collapse";
import { CrossFade } from "@/components/cross-fade";
import { ClockIcon } from "@/components/icons";
import { Money } from "@/components/money";
import { MorphingText } from "@/components/ui/text-morph";
import { PlanLink } from "@/components/plan-link";
import { PlanRing } from "@/components/plan-ring";
import { PresenceList } from "@/components/presence-list";
import { RowButton } from "@/components/row-button";
import { changePaymentStatus } from "@/components/plan-actions";
import { StoreAvatar } from "@/components/store-avatar";
import { SegmentedControl } from "@/components/segmented-control";
import { SwipeToPay } from "@/components/swipe-to-pay";
import {
  beforePayday,
  dayHeading,
  installmentLabel,
  nextPaycheckCents,
  paycheckAfterBnpl,
  type ComingUpGroup,
  type ComingUpRow,
  type PlanProgress,
} from "@/lib/coming-up";
import type { ProviderOwed } from "@/lib/dashboard";
import { formatCents, formatDueDate, formatSignedCents } from "@/lib/format";
import { SAVE_FAILED } from "@/lib/messages";
import { providerLabel } from "@/lib/plan-form";
import type { ISODate, PaySchedule, Payment, Plan } from "@/lib/types";
import { cn } from "@/lib/utils";
import { COMING_UP_ID, groupKey, planHref, rowKey } from "./coming-up-card";

type Items = { plan: Plan; payments: Payment[] }[];

/**
 * The phone dashboard (R5-Phone): the charcoal total card, a sideways row of
 * plan rings, what's due before payday, subscriptions, and the coming
 * payments by day.
 */
export function PhoneDashboard({
  items,
  totalOwedCents,
  activePlanCount,
  owed,
  plans,
  groups,
  schedule,
  subscriptions,
  today,
}: {
  items: Items;
  totalOwedCents: number;
  activePlanCount: number;
  owed: ProviderOwed[];
  plans: PlanProgress[];
  groups: ComingUpGroup[];
  schedule: PaySchedule | null;
  /** The subscriptions card, placed after what's due before payday. */
  subscriptions?: ReactNode;
  today: ISODate;
}) {
  return (
    <div className="flex flex-col">
      <TotalOwedCard
        items={items}
        totalOwedCents={totalOwedCents}
        activePlanCount={activePlanCount}
        owed={owed}
        schedule={schedule}
        today={today}
      />
      {plans.length > 0 && <RingRow plans={plans} />}
      {schedule && (
        <BeforePaydayCard items={items} schedule={schedule} today={today} />
      )}
      {subscriptions}
      <ComingUpList groups={groups} today={today} />
    </div>
  );
}

function TotalOwedCard({
  items,
  totalOwedCents,
  activePlanCount,
  owed,
  schedule,
  today,
}: {
  items: Items;
  totalOwedCents: number;
  activePlanCount: number;
  owed: ProviderOwed[];
  schedule: PaySchedule | null;
  today: ISODate;
}) {
  const after = schedule ? paycheckAfterBnpl(items, schedule, today) : null;
  // With a pay schedule, the number can switch to what the next paycheck
  // has to cover. The heading changes with it, so the switch isn't silent.
  const [view, setView] = useState<"total" | "paycheck">("total");
  const showPaycheck = view === "paycheck" && schedule !== null;
  const perPaycheck = schedule ? nextPaycheckCents(items, schedule, today) : 0;
  return (
    <section
      aria-labelledby="total-owed"
      className="rounded-xl border border-hero-border bg-hero px-5 pt-5 pb-4 text-hero-ink"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="total-owed" className="text-sm font-normal text-hero-muted">
            {showPaycheck ? "Due from your next paycheck" : "Total owed"}
          </h2>
          <p
            className="mt-0.5 overflow-hidden text-4xl font-extrabold tracking-[-0.02em]"
            aria-live="polite"
          >
            <CrossFade value={view} variant="slide">
              {showPaycheck ? (
                <Money cents={perPaycheck} />
              ) : (
                <Money cents={totalOwedCents} morph="total-owed" />
              )}
            </CrossFade>
          </p>
        </div>
        <span className="mt-1 rounded-md bg-hero-chip px-[9px] py-[5px] text-xs font-semibold">
          {activePlanCount} {activePlanCount === 1 ? "plan" : "plans"}
        </span>
      </div>
      {schedule && (
        <SegmentedControl
          tone="hero"
          label="Show"
          className="mt-3"
          value={view}
          onChange={setView}
          options={[
            { value: "total", label: "Total" },
            { value: "paycheck", label: "Next paycheck" },
          ]}
        />
      )}
      {owed.length > 0 && (
        <dl className="mt-3.5 flex flex-col gap-[7px] text-sm">
          {owed.map((p) => (
            <div key={p.provider} className="flex justify-between gap-3">
              <dt className="text-hero-soft">{providerLabel(p.provider)}</dt>
              <dd className="font-semibold">{formatCents(p.cents)}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-3.5 flex justify-between gap-3 border-t border-hero-chip pt-3 text-[13px]">
        {after ? (
          <>
            <span className="text-hero-soft">{after.label}</span>
            <MorphingText text={after.amount} className="font-bold text-hero-amber" />
          </>
        ) : (
          <>
            <span className="text-hero-soft">Your next paycheck</span>
            <Link
              href="/paycheck"
              className="rounded-sm font-bold text-hero-amber underline underline-offset-2"
            >
              Add your pay schedule
            </Link>
          </>
        )}
      </div>
    </section>
  );
}

function RingRow({ plans }: { plans: PlanProgress[] }) {
  return (
    <section aria-labelledby="phone-plans" className="mt-[18px]">
      <h2 id="phone-plans" className="sr-only">
        Your plans
      </h2>
      {/* Runs to the screen edges and scrolls sideways; each ring is a link.
          `relative` keeps the absolutely positioned screen-reader text inside
          the scroller, so it can't widen the page. */}
      {/* pt-1: room for a ring lifting on keyboard focus (.lift). */}
      <ul className="relative -mx-5 -mt-1 flex gap-3.5 overflow-x-auto px-5 pt-1 pb-1">
        {plans.map((p) => (
          <li key={p.planId} className="w-[72px] flex-none">
            <PlanLink
              href={planHref(p.planId)}
              className="lift flex flex-col items-center rounded-lg text-center"
            >
              <PlanRing
                merchant={p.merchant}
                provider={p.provider}
                paidCount={p.paidCount}
                count={p.count}
                late={p.lateCount > 0}
                variant="phone"
                morph="source"
              />
              <span className="mt-1.5 w-full truncate text-[13px] font-semibold">
                {p.merchant}
              </span>
              {p.lateCount > 0 ? (
                <span className="text-xs text-red">
                  {p.lateCount} late
                  <span className="sr-only">
                    , {p.paidCount} of {p.count} paid
                  </span>
                </span>
              ) : p.paidCount === p.count ? (
                <span className="text-xs font-semibold text-paid">
                  Paid off
                </span>
              ) : (
                <span className="text-xs text-muted">
                  {p.paidCount} of {p.count}
                  <span className="sr-only"> paid</span>
                </span>
              )}
              <span className="sr-only">, {formatCents(p.leftCents)} left</span>
            </PlanLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

function BeforePaydayCard({
  items,
  schedule,
  today,
}: {
  items: Items;
  schedule: PaySchedule;
  today: ISODate;
}) {
  const { totalCents, sentence } = beforePayday(items, schedule, today);
  return (
    <section
      aria-labelledby="before-payday"
      className="mt-[18px] flex items-center gap-3.5 rounded-xl bg-surface px-[18px] py-4"
    >
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-bg text-amber-text"
      >
        <ClockIcon size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="before-payday" className="text-[17px] font-bold">
          Before payday
        </h2>
        <p className="text-sm text-muted">{sentence}</p>
      </div>
      {/* Top-aligned with the text block (taller than the icon), so the amount
          shares the title's baseline. */}
      <span className="shrink-0 self-start text-right text-[17px] font-bold">
        {formatSignedCents(-totalCents)}
      </span>
    </section>
  );
}

function ComingUpList({
  groups,
  today,
}: {
  groups: ComingUpGroup[];
  today: ISODate;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [error, setError] = useState<string | null>(null);
  // The row whose options sheet is open.
  const [options, setOptions] = useState<ComingUpRow | null>(null);

  // Swipe or tap: the payment is marked paid (with an Undo toast) and its
  // row leaves the list, so focus moves to the list's heading.
  async function markPaid(row: ComingUpRow) {
    setError(null);
    try {
      await changePaymentStatus(row.planId, row.index, "paid");
      headingRef.current?.focus();
    } catch {
      setError(SAVE_FAILED);
    }
  }

  return (
    <section
      id={COMING_UP_ID}
      aria-labelledby="phone-coming-up"
      className="mt-[18px] scroll-mt-4"
    >
      <h2
        ref={headingRef}
        id="phone-coming-up"
        tabIndex={-1}
        className="sr-only"
      >
        Coming up
      </h2>
      {error && (
        <p role="alert" className="mb-3 px-1 text-sm font-medium text-red">
          {error}
        </p>
      )}
      {groups.length === 0 && (
        <p className="rounded-xl bg-surface px-[18px] py-4 text-sm text-muted">
          Nothing left to pay. Every plan is paid off.
        </p>
      )}
      {/* A paid row (and a group left empty) collapses its height. */}
      <PresenceList items={groups} keyOf={groupKey}>
        {(group, groupLeaving, i) => (
          <Collapse open={!groupLeaving} speed="medium">
            <h3
              className={cn(
                "flex justify-between gap-3 px-1 pb-2 text-base font-semibold",
                group.kind === "overdue" ? "text-red" : "text-muted",
                i > 0 && "pt-[18px]",
              )}
            >
              <span>
                {/* The date stays in one piece; the chip can wrap instead. */}
                <span className="whitespace-nowrap">
                  {group.kind === "overdue"
                    ? "Overdue"
                    : dayHeading(group.date, today)}
                </span>
                {group.busyWeek && (
                  <span className="ml-1 rounded-md bg-amber-bg px-2 py-0.5 text-[13px] text-amber-text-strong">
                    Busy week
                  </span>
                )}
              </span>
              <span>
                <span className="sr-only">Total </span>
                {formatSignedCents(-group.totalCents)}
              </span>
            </h3>
            <ul className="overflow-hidden rounded-xl bg-surface">
              <PresenceList items={group.rows} keyOf={rowKey}>
                {(row, leaving) => (
                  <li
                    // row-host: with a mouse, More slides in on hover or focus.
                    className="row-host border-b border-surface-2 last:border-b-0"
                  >
                    <Collapse open={!leaving} speed="medium">
                      {/* Swipe right past 40% to mark paid (phones); the button
                    below the amount does the same with a tap. */}
                      <SwipeToPay enabled onPaid={() => markPaid(row)}>
                        <div className="relative flex items-center gap-3.5 px-[18px] py-3">
                          <StoreAvatar
                            merchant={row.merchant}
                            provider={row.provider}
                            className="size-11 rounded-full text-[17px] font-extrabold"
                          />
                          <span className="min-w-0 flex-1">
                            <Link
                              href={planHref(row.planId)}
                              // The link's ::after covers the row: a 68px tap target.
                              className="block truncate rounded-sm text-[17px] font-bold after:absolute after:inset-0"
                            >
                              {row.merchant}
                            </Link>
                            <span className="block text-sm text-muted">
                              {providerLabel(row.provider)},{" "}
                              {group.kind === "overdue" ? (
                                <>
                                  due{" "}
                                  <span className="whitespace-nowrap">
                                    {formatDueDate(row.payment.dueDate, today)}
                                  </span>
                                </>
                              ) : (
                                installmentLabel(row, "short")
                              )}
                            </span>
                          </span>
                          {/* On the store name's baseline (the text block is taller
                    than the avatar, so both start at the row's top). */}
                          <span className="flex shrink-0 flex-col items-end gap-1.5 self-start">
                            <span className="text-right text-[17px] font-bold">
                              {formatSignedCents(-row.payment.amountCents)}
                            </span>
                            {/* Above the row's link (its ::after covers the row). */}
                            {/* 44px tall to the touch, drawn at 32px. More is
                          44px wide, pulled 6px left, and sits flush with Mark
                          paid: the icon stays where the 32px button had it. */}
                            <span className="relative flex">
                              <RowButton
                                variant="ghost"
                                icon
                                aria-label={`More options: ${row.merchant}, ${formatCents(row.payment.amountCents)}`}
                                className="row-reveal -ml-1.5"
                                onClick={() => setOptions(row)}
                              >
                                <EllipsisIcon aria-hidden className="size-4" />
                              </RowButton>
                              <RowButton onClick={() => markPaid(row)}>
                                Mark paid
                                <span className="sr-only">
                                  : {row.merchant},{" "}
                                  {formatCents(row.payment.amountCents)}
                                </span>
                              </RowButton>
                            </span>
                          </span>
                        </div>
                      </SwipeToPay>
                    </Collapse>
                  </li>
                )}
              </PresenceList>
            </ul>
          </Collapse>
        )}
      </PresenceList>
      <PaymentOptionsSheet
        row={options}
        today={today}
        onClose={() => setOptions(null)}
        onMarkPaid={(row) => {
          setOptions(null);
          markPaid(row);
        }}
      />
    </section>
  );
}

/**
 * A Coming up payment's options, in the bottom sheet: Mark paid, Extra
 * payment (the plan page's panel) and Edit plan. Drag the handle down, Esc,
 * or the close button closes it.
 */
function PaymentOptionsSheet({
  row,
  today,
  onClose,
  onMarkPaid,
}: {
  row: ComingUpRow | null;
  today: ISODate;
  onClose: () => void;
  onMarkPaid: (row: ComingUpRow) => void;
}) {
  // Keeps the last row while the sheet slides away.
  const [shown, setShown] = useState(row);
  if (row && row !== shown) setShown(row);
  const r = row ?? shown;
  const option =
    "press flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] font-semibold hover:bg-surface-2";
  return (
    <BottomSheet
      open={row !== null}
      onOpenChange={(open) => !open && onClose()}
      title={r ? r.merchant : "Payment"}
    >
      {r && (
        <>
          <p className="-mt-1 mb-3 text-sm text-muted">
            {formatCents(r.payment.amountCents)}, due{" "}
            {formatDueDate(r.payment.dueDate, today)}
          </p>
          <div className="flex flex-col gap-1">
            <button
              type="button"
              className={option}
              onClick={() => onMarkPaid(r)}
            >
              <CheckIcon aria-hidden className="size-5 text-paid" /> Mark paid
            </button>
            <Link
              href={`${planHref(r.planId)}#extra-payment`}
              className={option}
              onClick={onClose}
            >
              <PlusIcon aria-hidden className="size-5 text-amber-text" /> Extra
              payment
            </Link>
            <Link
              href={`/plans/edit?id=${encodeURIComponent(r.planId)}`}
              className={option}
              onClick={onClose}
            >
              <PencilIcon aria-hidden className="size-5 text-muted" /> Edit plan
            </Link>
          </div>
        </>
      )}
    </BottomSheet>
  );
}
