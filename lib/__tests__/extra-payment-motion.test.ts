import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { motionDuration, type MotionSpeed } from "@/lib/motion";

/*
 * Reduced motion, for the extra payment panel: every bar, dot, strikethrough,
 * count-up, cross-fade, shake and the paid-off ring must jump straight to its
 * end state. The panel times everything with --motion-* tokens, so that holds
 * when (1) each token it uses is 0 under prefers-reduced-motion, (2) nothing
 * in it hard-codes a duration, and (3) the global rule ends every remaining
 * animation and transition at once.
 */

const read = (path: string) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const PANEL_FILES = [
  "components/plans/extra-payment.tsx",
  "components/draw-check.tsx",
  "components/cross-fade.tsx",
  "components/use-shake.ts",
];

function reducedBlock(css: string): string {
  const start = css.indexOf("@media (prefers-reduced-motion: reduce)");
  expect(start).toBeGreaterThan(-1);
  // The block runs to the first line that is just "}".
  const end = css.indexOf("\n}\n", start);
  return css.slice(start, end);
}

describe("extra payment panel under reduced motion", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("jumps every motion to its end state", () => {
    const css = read("app/globals.css");
    const reduced = reducedBlock(css);
    const source = PANEL_FILES.map(read).join("\n");

    // (1) Every token the panel uses is zeroed.
    const tokens = new Set(
      [...source.matchAll(/--motion-([a-z-]+)/g)]
        .map((m) => m[1])
        .filter((t) => t !== "ease"),
    );
    expect([...tokens].sort()).toEqual(
      expect.arrayContaining(["base", "slow", "stagger-tight"]),
    );
    // The summary counts up at the "medium" speed (--motion-medium).
    expect(source).toMatch(/useCountUp\([^)]*"medium"\)/);
    tokens.add("medium");
    for (const token of tokens) {
      expect(reduced).toMatch(new RegExp(`--motion-${token}: 0ms;`));
    }

    // (2) No hard-coded durations or delays (a 0s delay is no delay).
    expect(source).not.toMatch(/\b[1-9]\d*m?s\b/);
    expect(source).not.toMatch(/duration-\d/);
    expect(source).not.toMatch(/delay-\d/);

    // (3) Anything left ends at once, with no delay, holding its end state.
    expect(reduced).toMatch(/animation-duration: 0\.01ms !important/);
    expect(reduced).toMatch(/animation-delay: 0s !important/);
    expect(reduced).toMatch(/transition-duration: 0\.01ms !important/);
    expect(reduced).toMatch(/transition-delay: 0s !important/);
    // Draw-ons fill "both", so they rest drawn rather than snapping back.
    expect(read("components/draw-check.tsx")).toMatch(/\bboth`/);

    // The count-up summary (JavaScript) gets 0ms for every speed.
    vi.stubGlobal("window", {
      matchMedia: (q: string) => ({ matches: q.includes("reduce") }),
    });
    const speeds: MotionSpeed[] = ["fast", "base", "medium", "slow", "slower"];
    for (const speed of speeds) expect(motionDuration(speed)).toBe(0);
  });
});
