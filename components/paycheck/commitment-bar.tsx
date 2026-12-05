"use client";

import type { ProviderSegment } from "@/lib/paycheck";
import { cn } from "@/lib/utils";

/**
 * A check's bar, split by provider in provider colours, with a thin mark at
 * half of take-home once 50% or more is committed. Decorative: the
 * percentage and its "50% or more" note are printed beside it and the split
 * is listed for screen readers in the card.
 *
 * On load the bar is simply there. When the split changes (a payment
 * paid, a plan added), each segment eases to its new width (--motion-slow),
 * and a provider that wasn't in the bar grows in from nothing (the
 * .bar-segment rule in globals.css, once the bar is ready). Reduced motion
 * jumps to the new widths.
 */
export function CommitmentBar({
  segments,
  markerPercent,
  className,
}: {
  segments: ProviderSegment[];
  /** From 50% committed: a thin line where half of take-home falls. */
  markerPercent?: number;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("relative", className)}>
      <div ref={markReady} className="flex h-2 overflow-hidden rounded-sm bg-surface-2">
        {segments.map((s) => (
          <div
            key={s.provider}
            // A 2px card-coloured gap between providers.
            className="bar-segment h-full border-r-2 border-surface last:border-r-0"
            style={{
              width: `${s.widthPercent}%`,
              backgroundColor: `var(--provider-${s.provider})`,
            }}
          />
        ))}
      </div>
      {markerPercent !== undefined && (
        // Taller than the bar, with a card-coloured edge so it reads over
        // any provider colour.
        <span
          className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-ink ring-1 ring-surface transition-[left] duration-(--motion-slow) ease-motion"
          style={{ left: `${markerPercent}%` }}
        />
      )}
    </div>
  );
}

/**
 * Marks the bar ready a frame after it first paints, so only segments added
 * after that grow in (see .bar-segment).
 */
function markReady(el: HTMLDivElement | null) {
  if (!el) return;
  requestAnimationFrame(() => el.setAttribute("data-ready", ""));
}
