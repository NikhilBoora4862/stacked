"use client";

import { useEffect, useState } from "react";
import { formatCents } from "@/lib/format";
import { rollingChars } from "@/lib/odometer";
import { cn } from "@/lib/utils";
import { recallValue, rememberValue } from "./motion-memory";

/**
 * The value to roll from: the previous value when `value` changes (or, on
 * mount, the value last shown under `memoryKey` in this tab). `version`
 * changes with every roll so the digits restart their animation.
 */
export function useRollFrom(value: number, memoryKey?: string) {
  const [state, setState] = useState(() => {
    const last = recallValue(memoryKey);
    return {
      value,
      from: last !== undefined && last !== value ? last : undefined,
      version: 0,
    };
  });
  // Adjusting state during render (not in an effect) when the value changes.
  if (state.value !== value) {
    setState({ value, from: state.value, version: state.version + 1 });
  }
  useEffect(() => rememberValue(memoryKey, value), [memoryKey, value]);
  return { from: state.from, version: state.version };
}

/**
 * `next`, with each digit that differs from `prev` rolling in odometer style.
 * Decorative: always render it aria-hidden next to the plain final text.
 */
export function RollingChars({
  prev,
  next,
  version,
  direction,
}: {
  prev: string | undefined;
  next: string;
  version: number;
  /** Set when `next` is part of a larger amount (its cents). */
  direction?: "up" | "down";
}) {
  return rollingChars(prev, next, direction).map((c) =>
    c.from === undefined ? (
      <span key={c.key}>{c.char}</span>
    ) : (
      // One line tall, clipping a two-line column that slides by half its
      // height: old digit out, new digit in.
      <span
        key={`${c.key}-${version}`}
        className="inline-block h-[1lh] overflow-hidden align-top"
      >
        <span
          className={cn(
            "flex flex-col",
            c.direction === "up"
              ? "animate-[roll-up_var(--motion-slow)_var(--motion-ease)_both]"
              : "animate-[roll-down_var(--motion-slow)_var(--motion-ease)_both]",
          )}
        >
          <span className="h-[1lh]">{c.direction === "up" ? c.from : c.char}</span>
          <span className="h-[1lh]">{c.direction === "up" ? c.char : c.from}</span>
        </span>
      </span>
    ),
  );
}

/**
 * A plain amount ("$811.52") whose changed digits roll. Screen readers get
 * only the final value, from a polite live region.
 */
export function RollingAmount({
  cents,
  memoryKey,
  className,
}: {
  cents: number;
  memoryKey?: string;
  className?: string;
}) {
  const { from, version } = useRollFrom(cents, memoryKey);
  const text = formatCents(cents);
  return (
    <span className={cn("whitespace-nowrap", className)}>
      <span className="sr-only" aria-live="polite">
        {text}
      </span>
      <span aria-hidden>
        <RollingChars
          prev={from === undefined ? undefined : formatCents(from)}
          next={text}
          version={version}
        />
      </span>
    </span>
  );
}
