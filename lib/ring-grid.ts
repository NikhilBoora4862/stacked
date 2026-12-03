/*
 * Columns for the dashboard's "Your plans" rings. Every ring gets at least
 * RING_COLUMN_MIN px; when all of them fit, they share one row. When they
 * don't, the rows are balanced (5 rings in room for 4 are 3 + 2, never
 * 4 + 1), so no ring is left alone on a row.
 */

export const RING_COLUMN_MIN = 92;
export const RING_GAP = 10;
/** Widths are checked up to this many columns; wider cards use the last. */
export const RING_MAX_FIT = 12;

/** How many ring columns fit in `width` px. */
export function ringsThatFit(width: number): number {
  return Math.max(1, Math.floor((width + RING_GAP) / (RING_COLUMN_MIN + RING_GAP)));
}

/** The narrowest width that holds `fit` columns. */
export function ringFitWidth(fit: number): number {
  return fit * RING_COLUMN_MIN + (fit - 1) * RING_GAP;
}

/**
 * The grid's column count for `count` rings when `fit` columns fit:
 * "auto-fill" (a full row of fixed tracks, rings from the left) when every
 * ring fits on one row, otherwise the fewest columns that keep the same
 * number of rows, and never one ring alone on the last row.
 */
export function ringColumns(count: number, fit: number): number | "auto-fill" {
  if (count <= fit) return "auto-fill";
  const rows = Math.ceil(count / fit);
  let cols = Math.ceil(count / rows);
  // Balanced rows can still end on one ring (10 in 3 columns): use fewer
  // columns until the last row has company. Two columns of an odd count
  // can't avoid it.
  while (cols > 2 && count % cols === 1) cols--;
  return cols;
}

/*
 * One container-query class per number of columns that fits, written out in
 * full so Tailwind finds them. Each reads its column count from a CSS
 * variable that ringGridStyle sets for the actual number of rings. The
 * widths are ringFitWidth(1..12); a test keeps them in step.
 */
export const RING_GRID_CLASSES = [
  "grid-cols-[repeat(var(--ring-cols-1),minmax(min(92px,100%),1fr))]",
  "@min-[194px]:grid-cols-[repeat(var(--ring-cols-2),minmax(min(92px,100%),1fr))]",
  "@min-[296px]:grid-cols-[repeat(var(--ring-cols-3),minmax(min(92px,100%),1fr))]",
  "@min-[398px]:grid-cols-[repeat(var(--ring-cols-4),minmax(min(92px,100%),1fr))]",
  "@min-[500px]:grid-cols-[repeat(var(--ring-cols-5),minmax(min(92px,100%),1fr))]",
  "@min-[602px]:grid-cols-[repeat(var(--ring-cols-6),minmax(min(92px,100%),1fr))]",
  "@min-[704px]:grid-cols-[repeat(var(--ring-cols-7),minmax(min(92px,100%),1fr))]",
  "@min-[806px]:grid-cols-[repeat(var(--ring-cols-8),minmax(min(92px,100%),1fr))]",
  "@min-[908px]:grid-cols-[repeat(var(--ring-cols-9),minmax(min(92px,100%),1fr))]",
  "@min-[1010px]:grid-cols-[repeat(var(--ring-cols-10),minmax(min(92px,100%),1fr))]",
  "@min-[1112px]:grid-cols-[repeat(var(--ring-cols-11),minmax(min(92px,100%),1fr))]",
  "@min-[1214px]:grid-cols-[repeat(var(--ring-cols-12),minmax(min(92px,100%),1fr))]",
].join(" ");

/** The CSS variables RING_GRID_CLASSES read, for `count` rings. */
export function ringGridStyle(count: number): Record<string, string> {
  const style: Record<string, string> = {};
  for (let fit = 1; fit <= RING_MAX_FIT; fit++) {
    style[`--ring-cols-${fit}`] = String(ringColumns(count, fit));
  }
  return style;
}
