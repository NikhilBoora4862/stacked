/*
 * Count-up math: the amount to show part-way through animating from one
 * total to another. Pure; the timing lives in components/use-count-up.ts.
 */

/**
 * Whole cents between `from` and `to` at eased `progress` (0..1). Exact at
 * the ends: 0 gives `from`, 1 (or more) gives `to`, to the cent.
 */
export function interpolateCents(
  from: number,
  to: number,
  progress: number,
): number {
  if (progress >= 1) return to;
  if (progress <= 0) return from;
  return Math.round(from + (to - from) * progress);
}

/**
 * Where a count-up should start: the amount last shown for this key, or
 * nothing (no animation) when it's the first time or nothing changed.
 */
export function countUpStart(
  remembered: number | undefined,
  value: number,
): number | undefined {
  return remembered === undefined || remembered === value
    ? undefined
    : remembered;
}

/**
 * A count up from zero, part-way through: `progress` is linear time (0..1),
 * eased with `ease`. Exactly `value` once progress reaches 1, so a value
 * that changes mid-count lands on the new one.
 */
export function countFromZero(
  value: number,
  progress: number,
  ease: (t: number) => number,
): number {
  return progress >= 1 ? value : interpolateCents(0, value, ease(Math.max(0, progress)));
}
