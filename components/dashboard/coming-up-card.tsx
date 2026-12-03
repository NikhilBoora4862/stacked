"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Collapse } from "@/components/collapse";
import { changePaymentStatus } from "@/components/plan-actions";
import { PresenceList } from "@/components/presence-list";
import { StoreAvatar } from "@/components/store-avatar";
import { Button } from "@/components/ui/button";
import {
  dayHeading,
  installmentLabel,
  type ComingUpGroup,
  type ComingUpRow,
} from "@/lib/coming-up";
import { formatCents, formatDueDate, formatSignedCents } from "@/lib/format";
import { SAVE_FAILED } from "@/lib/messages";
import { providerLabel } from "@/lib/plan-form";
import type { ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";

export const COMING_UP_ID = "coming-up";

/** Keys for Coming up's groups and rows (PresenceList). */
export const groupKey = (g: ComingUpGroup) => `${g.kind}-${g.date}`;
export const rowKey = (r: ComingUpRow) => r.payment.id;

export function planHref(planId: string): string {
  return `/plans/view?id=${encodeURIComponent(planId)}`;
}

/**
 * Desktop "Coming up": overdue payments (with Mark paid), then the next few
 * days, each with its total. "Busy week" marks a week with 2+ payments.
 */
export function ComingUpCard({
  groups,
  today,
  className,
}: {
  groups: ComingUpGroup[];
  today: ISODate;
  className?: string;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [error, setError] = useState<string | null>(null);

  async function markPaid(row: ComingUpRow) {
    setError(null);
    try {
      await changePaymentStatus(row.planId, row.index, "paid");
      // The row is gone, so put focus somewhere that still exists.
      headingRef.current?.focus();
    } catch {
      setError(SAVE_FAILED);
    }
  }

  return (
    <section
      id={COMING_UP_ID}
      aria-labelledby="coming-up-heading"
      className={cn("surface scroll-mt-4 px-[22px] pt-5 pb-[13px]", className)}
    >
      <div className="flex items-baseline justify-between">
        <h2
          id="coming-up-heading"
          ref={headingRef}
          tabIndex={-1}
          className="text-[17px] font-bold"
        >
          Coming up
        </h2>
        <Link
          href="/calendar"
          className="link-draw rounded-sm text-[13px] font-semibold text-muted hover:text-amber-text"
        >
          See all<span className="sr-only"> payments in the calendar</span>
        </Link>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-[13px] font-medium text-red">
          {error}
        </p>
      )}

      {groups.length === 0 ? (
        <p className="mt-3.5 pb-2 text-sm text-muted">
          Nothing left to pay. Every plan is paid off.
        </p>
      ) : (
        // A paid row (and a group left empty) collapses its height.
        <PresenceList items={groups} keyOf={groupKey}>
          {(group, groupLeaving, i) => (
            <Collapse open={!groupLeaving} speed="medium">
              <h3
                className={cn(
                  "flex justify-between py-1.5 text-[13px] font-semibold",
                  group.kind === "overdue" ? "text-red" : "text-muted",
                  i === 0 ? "mt-3.5" : "mt-2 border-t border-line pt-3",
                )}
              >
                <span>
                  {/* The date stays in one piece; the chip can wrap instead. */}
                  <span className="whitespace-nowrap">
                    {group.kind === "overdue"
                      ? `Overdue since ${formatDueDate(group.date, today)}`
                      : dayHeading(group.date, today)}
                  </span>
                  {group.busyWeek && (
                    <span className="ml-1.5 rounded-md bg-amber-bg px-[7px] py-0.5 text-xs text-amber-text-strong">
                      Busy week
                    </span>
                  )}
                </span>
                <span>
                  <span className="sr-only">Total </span>
                  {formatSignedCents(-group.totalCents)}
                </span>
              </h3>
              <ul>
                <PresenceList items={group.rows} keyOf={rowKey}>
                  {(row, leaving) => (
                    <li>
                      <Collapse open={!leaving} speed="medium">
                        {/* The whole row opens the plan (the link's ::after) and
                    fills on hover or focus (.lift-row); Mark paid sits
                    above the link. */}
                        <div className="lift-row relative -mx-2 flex items-center gap-3 rounded-lg px-2 py-[9px]">
                          <StoreAvatar
                            merchant={row.merchant}
                            provider={row.provider}
                            className="size-[38px] rounded-xl text-sm font-bold"
                          />
                          <span className="min-w-0 flex-1">
                            <Link
                              href={planHref(row.planId)}
                              className="block truncate rounded-sm text-[15px] font-semibold outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-amber-text"
                            >
                              {row.merchant}
                            </Link>
                            <span className="block text-[13px] text-muted">
                              {providerLabel(row.provider)},{" "}
                              {installmentLabel(row)}
                            </span>
                          </span>
                          {group.kind === "overdue" && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="relative z-10 bg-transparent font-semibold"
                              onClick={() => markPaid(row)}
                            >
                              Mark paid
                              <span className="sr-only">
                                : {row.merchant},{" "}
                                {formatCents(row.payment.amountCents)}
                              </span>
                            </Button>
                          )}
                          {/* On the store name's baseline: the text block is taller
                      than the avatar, so both start at the row's top. */}
                          <span className="min-w-[68px] shrink-0 self-start text-right text-[15px] font-semibold">
                            {formatCents(row.payment.amountCents)}
                          </span>
                        </div>
                      </Collapse>
                    </li>
                  )}
                </PresenceList>
              </ul>
            </Collapse>
          )}
        </PresenceList>
      )}
    </section>
  );
}
