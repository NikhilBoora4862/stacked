"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Shows `children` for `value`. When `value` changes, the new content fades
 * in over the old as the old fades out (both stacked in one grid cell, so
 * nothing shifts). Nothing animates on the first render.
 */
export function CrossFade({
  value,
  children,
  className,
  variant = "fade",
}: {
  value: string;
  children: ReactNode;
  className?: string;
  /** "slide": the old content slides out the top, the new in from below. */
  variant?: "fade" | "slide";
}) {
  const out =
    variant === "slide"
      ? "leave-rise"
      : "leave-fade";
  const into =
    variant === "slide"
      ? "enter-rise"
      : "enter-fade";
  const [state, setState] = useState<{
    value: string;
    current: ReactNode;
    previous: ReactNode | null;
    n: number;
  }>({ value, current: children, previous: null, n: 0 });
  // Adjusting state during render when the value changes.
  if (state.value !== value) {
    setState({ value, current: children, previous: state.current, n: state.n + 1 });
  }
  const current = state.value === value ? children : state.current;

  return (
    <span className={cn("inline-grid", className)}>
      {state.previous !== null && (
        <span
          key={`out-${state.n}`}
          aria-hidden
          className={cn("[grid-area:1/1]", out)}
          // Gone once faded out (its own transition, not a child's).
          onTransitionEnd={(e) => {
            if (e.target === e.currentTarget) setState((s) => ({ ...s, previous: null }));
          }}
        >
          {state.previous}
        </span>
      )}
      <span
        key={`in-${state.n}`}
        className={cn(
          "[grid-area:1/1]",
          state.n > 0 && into,
        )}
      >
        {current}
      </span>
    </span>
  );
}
