"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { arrivedByNavigation } from "@/components/route-memory";
import { useCountUpOnce } from "@/components/use-count-up";
import { formatCents } from "@/lib/format";
import {
  describePeak,
  lineGeometry,
  peakIndex,
  seriesKey,
  trendDescription,
  type TrendPoint,
  type TrendUnit,
} from "@/lib/trend";
import type { ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";

/** The line's box: stretched to the card's width, so the stroke doesn't scale. */
const W = 100;
const H = 56;
const PAD = 6;

/**
 * A small card with one amber line: a headline total, the line, a dot on
 * the peak, and the first and last labels under it. The line draws in and
 * the headline counts up from zero when the page was opened by a user
 * action (a navigation in this tab); the line draws again when the data
 * changes. A page load shows it finished. Reduced motion: always finished.
 */
export function TrendCard({
  id,
  title,
  caption,
  points,
  unit,
  today,
  startLabel,
  endLabel,
  className,
}: {
  id: string;
  title: string;
  /** One line under the title: what the headline total covers. */
  caption: string;
  points: TrendPoint[];
  unit: TrendUnit;
  today: ISODate;
  startLabel: string;
  endLabel: string;
  className?: string;
}) {
  const pathname = usePathname();
  const [opened] = useState(() => arrivedByNavigation(pathname));
  const key = seriesKey(points);
  const [lastKey, setLastKey] = useState(key);
  const [changed, setChanged] = useState(false);
  if (key !== lastKey) {
    setLastKey(key);
    setChanged(true);
  }
  const draw = opened || changed;

  const total = points.reduce((sum, p) => sum + p.cents, 0);
  const shown = useCountUpOnce(total, opened);
  const { d, points: xy } = lineGeometry(
    points.map((p) => p.cents),
    W,
    H,
    PAD,
  );
  const peak = peakIndex(points);
  const peakText = describePeak(points, unit, today);

  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn("surface scroll-mt-24 px-[22px] py-5", className)}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={`${id}-title`} className="text-[17px] font-bold">
          {title}
        </h2>
        <p className="shrink-0 text-[17px] font-bold tabular-nums">{formatCents(shown)}</p>
      </div>
      <p className="mt-0.5 text-[13px] text-muted">{caption}</p>
      <div
        role="img"
        aria-label={trendDescription(points, unit, today)}
        className="relative mt-4 h-14"
      >
        <svg
          key={key}
          aria-hidden
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          overflow="visible"
          className={cn("absolute inset-0 size-full", draw && "trend-draw")}
        >
          <line
            x1={0}
            x2={W}
            y1={H - PAD}
            y2={H - PAD}
            className="stroke-line-2"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={d}
            fill="none"
            className="stroke-amber-text"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {peak >= 0 && (
          <span
            key={`peak-${key}`}
            aria-hidden
            className={cn(
              "absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-text ring-2 ring-surface",
              draw && "enter-fade",
            )}
            style={{
              left: `${(xy[peak].x / W) * 100}%`,
              top: `${(xy[peak].y / H) * 100}%`,
              ...(draw ? { "--enter-delay": "calc(var(--motion-slow) * 0.8)" } : {}),
            }}
          />
        )}
      </div>
      <div aria-hidden className="mt-2 flex justify-between text-xs text-muted tabular-nums">
        <span>{startLabel}</span>
        <span>{endLabel}</span>
      </div>
      {peakText && (
        <p className="mt-2 text-[13px] text-muted tabular-nums" aria-hidden>
          {peakText}
        </p>
      )}
    </section>
  );
}
