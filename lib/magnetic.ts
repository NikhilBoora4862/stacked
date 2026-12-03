/**
 * How far a magnetic button leans toward the pointer: the pointer's offset
 * from the button's center, as a share of half its size, times `max` px on
 * each axis (capped at `max`, never more).
 */
export function magneticOffset(
  dx: number,
  dy: number,
  halfWidth: number,
  halfHeight: number,
  max = 6,
): { x: number; y: number } {
  const lean = (d: number, half: number) =>
    half > 0 ? Math.max(-max, Math.min(max, (d / half) * max)) : 0;
  return { x: lean(dx, halfWidth), y: lean(dy, halfHeight) };
}
