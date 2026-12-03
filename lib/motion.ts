/*
 * The one motion curve, for JavaScript animations (count-up). CSS uses the
 * same curve through --motion-ease / Tailwind's ease-motion (globals.css).
 */

/** The control points of cubic-bezier(.2, .8, .2, 1). */
export const MOTION_CURVE = [0.2, 0.8, 0.2, 1] as const;

/** The same curve as a CSS easing string, for the Web Animations API. */
export const MOTION_EASING = `cubic-bezier(${MOTION_CURVE.join(", ")})`;

/**
 * An easing function for cubic-bezier(x1, y1, x2, y2): maps time 0..1 to
 * progress. Exact at both ends (0 → 0, 1 → 1).
 */
export function cubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): (t: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (s: number) => ((ax * s + bx) * s + cx) * s;
  const sampleY = (s: number) => ((ay * s + by) * s + cy) * s;
  const slopeX = (s: number) => (3 * ax * s + 2 * bx) * s + cx;

  /** The curve parameter s whose x is `x`. */
  function solve(x: number): number {
    // Newton's method, then bisection if it doesn't settle.
    let s = x;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(s) - x;
      if (Math.abs(err) < 1e-6) return s;
      const d = slopeX(s);
      if (Math.abs(d) < 1e-6) break;
      s -= err / d;
    }
    let lo = 0;
    let hi = 1;
    s = x;
    while (hi - lo > 1e-6) {
      if (sampleX(s) < x) lo = s;
      else hi = s;
      s = (lo + hi) / 2;
    }
    return s;
  }

  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return sampleY(solve(t));
  };
}

export const easeMotion = cubicBezier(...MOTION_CURVE);

export type MotionSpeed = "fast" | "base" | "medium" | "slow" | "slower";

const FALLBACK_MS: Record<MotionSpeed, number> = {
  fast: 200,
  base: 320,
  medium: 450,
  slow: 600,
  slower: 700,
};

/**
 * A duration in ms from the --motion-* tokens. 0 when the user prefers
 * reduced motion (the tokens are 0ms then). Browser only.
 */
export function motionDuration(speed: MotionSpeed): number {
  if (typeof window === "undefined") return 0;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return 0;
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(`--motion-${speed}`)
    .trim();
  const ms = parseFloat(raw);
  if (Number.isNaN(ms)) return FALLBACK_MS[speed];
  return raw.endsWith("ms") ? ms : raw.endsWith("s") ? ms * 1000 : ms;
}
