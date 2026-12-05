"use client";

import { Glide } from "@/components/glide";
import { cn } from "@/lib/utils";

/**
 * Two or more equal-width options; the highlight glides to the chosen one
 * (translate only, on the shared curve). The chosen option is also
 * aria-pressed and bold, so the highlight isn't the only sign.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  tone = "default",
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
  /** "hero" for the charcoal total card. */
  tone?: "default" | "hero";
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        // The buttons fill the track's full 44px height (the phone tap
        // target); the highlight is inset 2px all round, as before.
        "relative grid rounded-lg px-0.5",
        tone === "hero" ? "bg-hero-chip" : "bg-surface-2",
        className,
      )}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <Glide
        className={cn(
          // Concentric: the track's radius minus the 2px inset.
          "top-0.5 bottom-0.5 left-0.5 rounded-[calc(var(--radius-lg)-2px)]",
          tone === "hero" ? "bg-hero" : "bg-surface shadow-sm",
        )}
        style={{
          width: `calc((100% - 4px) / ${options.length})`,
          translate: `${index * 100}% 0`,
        }}
      />
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "press relative h-11 rounded-[calc(var(--radius-lg)-2px)] px-3 text-xs whitespace-nowrap",
              on
                ? "font-bold"
                : tone === "hero"
                  ? "font-medium text-hero-muted hover:text-hero-ink"
                  : "font-medium text-muted hover:text-ink",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
