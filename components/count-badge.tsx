"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * A small count. When the number changes it bumps (a brief scale up and
 * back; never on first render). `tone="alert"` is red while above 0 and
 * turns the success color at 0. The number itself is the signal; the bump
 * only draws the eye to it.
 */
export function CountBadge({
  count,
  tone = "neutral",
  className,
}: {
  count: number;
  tone?: "neutral" | "alert";
  className?: string;
}) {
  const [seen, setSeen] = useState({ count, changes: 0 });
  // Adjusting state during render when the count changes.
  if (seen.count !== count) setSeen({ count, changes: seen.changes + 1 });
  return (
    <span
      // A new key restarts the bump on every change.
      key={seen.changes}
      aria-hidden
      className={cn(
        "grid h-5 min-w-5 place-items-center rounded-md px-[5px] text-xs font-bold tabular-nums transition-colors duration-(--motion-base) ease-motion",
        seen.changes > 0 && "animate-[bump_var(--motion-base)_var(--motion-ease)]",
        tone === "alert"
          ? count > 0
            ? "bg-badge text-white"
            : "bg-paid text-on-paid"
          : "bg-surface-2 text-muted",
        className,
      )}
    >
      {count}
    </span>
  );
}
