"use client";

import Link from "next/link";
import { CountBadge } from "@/components/count-badge";
import { useIndicator } from "@/components/use-indicator";
import { PLAN_TABS, type PlanTab } from "@/lib/plan-payments";
import { cn } from "@/lib/utils";

/**
 * Upcoming, Paid and Overdue, as links (?show=), with counts. The amber
 * underline slides to the chosen tab; the chosen tab is also bold and
 * aria-current, so the underline isn't the only sign.
 */
export function PlanTabs({
  current,
  counts,
  query,
}: {
  current: PlanTab;
  counts: Record<PlanTab, number>;
  query: string;
}) {
  const index = PLAN_TABS.findIndex((t) => t.value === current);
  const { ref, box } = useIndicator<HTMLDivElement>(index);
  const href = (tab: PlanTab) => {
    const params = new URLSearchParams();
    if (tab !== "upcoming") params.set("show", tab);
    if (query) params.set("q", query);
    const qs = params.toString();
    return qs ? `/plans?${qs}` : "/plans";
  };
  return (
    <nav aria-label="Show plans" className="mb-4 border-b border-line">
      <div ref={ref} className="relative -mb-px flex gap-1 overflow-x-auto">
        {PLAN_TABS.map((tab) => {
          const on = tab.value === current;
          const count = counts[tab.value];
          return (
            <Link
              key={tab.value}
              href={href(tab.value)}
              data-indicator-item
              aria-current={on ? "page" : undefined}
              replace
              scroll={false}
              className={cn(
                "flex h-11 shrink-0 items-center gap-2 rounded-t-lg px-3 text-sm transition-colors duration-(--motion-fast) ease-motion",
                on ? "font-bold text-ink" : "font-medium text-muted hover:text-ink",
              )}
            >
              {tab.label}
              <CountBadge
                count={count}
                tone={tab.value === "overdue" ? "alert" : "neutral"}
              />
              <span className="sr-only">
                , {count} {count === 1 ? "plan" : "plans"}
              </span>
            </Link>
          );
        })}
        {box && (
          <span
            aria-hidden
            // 1px wide, scaled to the tab: it moves by transform only.
            className="pointer-events-none absolute bottom-0 left-0 h-0.5 w-px origin-left bg-amber transition-[translate,scale] duration-(--motion-base) ease-motion"
            style={{ translate: `${box.left}px 0`, scale: `${box.width} 1` }}
          />
        )}
      </div>
    </nav>
  );
}
