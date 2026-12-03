import type { ProviderSegment } from "@/lib/paycheck";
import { cn } from "@/lib/utils";

/**
 * A check's bar, split by provider in provider colours, with a thin mark at
 * half of take-home once 50% or more is committed. Decorative: the
 * percentage and its "50% or more" note are printed beside it and the split
 * is listed for screen readers in the card.
 *
 * The segments slide in one after another (--motion-stagger apart) when the
 * page opens and whenever the split changes: the bar is keyed by its
 * contents, so new data replays it. Reduced motion shows them at once.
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
  const key = segments.map((s) => `${s.provider}:${s.cents}`).join(",");
  return (
    <div aria-hidden className={cn("relative", className)}>
      <div className="flex h-2 overflow-hidden rounded-sm bg-surface-2">
        <div key={key} className="flex h-full w-full">
          {segments.map((s, i) => (
            <div
              key={s.provider}
              // A 2px card-coloured gap between providers.
              className="h-full origin-left animate-[grow-x_var(--motion-slow)_var(--motion-ease)_both] border-r-2 border-surface last:border-r-0"
              style={{
                width: `${s.widthPercent}%`,
                backgroundColor: `var(--provider-${s.provider})`,
                animationDelay: `calc(var(--motion-stagger) * ${i})`,
              }}
            />
          ))}
        </div>
      </div>
      {markerPercent !== undefined && (
        // Taller than the bar, with a card-coloured edge so it reads over
        // any provider colour.
        <span
          className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-ink ring-1 ring-surface"
          style={{ left: `${markerPercent}%` }}
        />
      )}
    </div>
  );
}
