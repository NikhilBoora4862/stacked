/*
 * Swipe to mark paid (phones). Pure gesture math so it can be tested:
 * which way a drag is going, how far the row follows the finger, and
 * whether letting go marks the payment paid or springs the row back.
 */

/** Movement before a drag counts as a swipe or a scroll, in px. */
export const SWIPE_SLOP = 8;
/** Drag past this share of the row's width to mark it paid. */
export const SWIPE_THRESHOLD = 0.4;

/**
 * "x" once a drag is clearly sideways (a swipe), "y" once it's clearly
 * up or down (the page scrolls instead), null while it's too small to say.
 */
export function swipeAxis(dx: number, dy: number, slop = SWIPE_SLOP): "x" | "y" | null {
  if (Math.abs(dx) < slop && Math.abs(dy) < slop) return null;
  return Math.abs(dx) > Math.abs(dy) ? "x" : "y";
}

/** How far the row follows the finger: rightward only, never past the row. */
export function swipeOffset(dx: number, width: number): number {
  return Math.min(Math.max(dx, 0), Math.max(width, 0));
}

/** 0 → 1 across the threshold: how much of the green layer's check shows. */
export function swipeProgress(offset: number, width: number, threshold = SWIPE_THRESHOLD): number {
  if (width <= 0) return 0;
  return Math.min(offset / (width * threshold), 1);
}

/** Past the threshold when let go: mark paid. Otherwise spring back. */
export function swipeOutcome(
  offset: number,
  width: number,
  threshold = SWIPE_THRESHOLD,
): "commit" | "cancel" {
  return width > 0 && offset >= width * threshold ? "commit" : "cancel";
}
