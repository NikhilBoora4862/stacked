import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buttonVariants } from "@/components/ui/button";
import { shouldPageTransition } from "@/lib/view-transition";

/*
 * Under prefers-reduced-motion every shared motion piece jumps to its end
 * state: the button's press, the dialogs' scale and fade, and route
 * changes. Checked against the stylesheet itself.
 */

const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

/** The bodies of every @media (prefers-reduced-motion: reduce) block. */
function reducedMotionBlocks(source: string): string[] {
  const blocks: string[] = [];
  const marker = "@media (prefers-reduced-motion: reduce)";
  let at = source.indexOf(marker);
  while (at >= 0) {
    const open = source.indexOf("{", at);
    let depth = 1;
    let i = open + 1;
    for (; i < source.length && depth > 0; i++) {
      if (source[i] === "{") depth++;
      else if (source[i] === "}") depth--;
    }
    blocks.push(source.slice(open + 1, i - 1));
    at = source.indexOf(marker, i);
  }
  return blocks;
}

/** Declarations for a selector inside the reduced-motion blocks. */
function reducedRule(selector: string): string {
  const all = reducedMotionBlocks(css).join("\n");
  const rule = new RegExp(
    `(?:^|[},])\\s*([^{}]*${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^{}]*)\\{([^}]*)\\}`,
    "m",
  ).exec(all);
  return rule ? rule[2] : "";
}

describe("reduced motion", () => {
  it("zeroes every duration token and all transitions and animations", () => {
    const all = reducedMotionBlocks(css).join("\n");
    for (const token of ["fast", "base", "medium", "slow", "slower"]) {
      expect(all).toMatch(new RegExp(`--motion-${token}:\\s*0ms`));
    }
    expect(all).toMatch(/transition-duration:\s*0\.01ms !important/);
    expect(all).toMatch(/animation-duration:\s*0\.01ms !important/);
  });

  it("stops the shared button's press from shrinking it", () => {
    expect(buttonVariants()).toContain("press");
    expect(css).toMatch(/\.press:active[^{]*\{\s*scale:\s*0\.97/);
    expect(reducedRule(".press:active")).toMatch(/scale:\s*none !important/);
  });

  it("opens and closes dialogs without scaling", () => {
    const alertDialog = readFileSync(
      join(process.cwd(), "components/ui/alert-dialog.tsx"),
      "utf8",
    );
    expect(alertDialog).toContain("dialog-popup");
    expect(alertDialog).toContain("dialog-backdrop");
    expect(css).toMatch(/\.dialog-popup:is\(\[data-starting-style\]/);
    expect(reducedRule(".dialog-popup")).toMatch(/scale:\s*none !important/);
  });

  it("changes routes without a page transition", () => {
    const click = {
      supported: true,
      reducedMotion: true,
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      defaultPrevented: false,
      opensElsewhere: false,
      sameOrigin: true,
      fromPath: "/",
      toPath: "/plans",
    };
    expect(shouldPageTransition(click)).toBe(false);
    expect(shouldPageTransition({ ...click, reducedMotion: false })).toBe(true);
    // And if one were running, nothing in it would move.
    expect(reducedRule("::view-transition-old(*)")).toMatch(
      /animation:\s*none !important/,
    );
  });

  it("keeps the other pieces in place: no rise, slide, turn or pop", () => {
    expect(reducedRule(".lift-nudge")).toMatch(/translate:\s*none !important/);
    expect(reducedRule(".tip")).toMatch(/translate:\s*none !important/);
    expect(reducedRule(".row-reveal")).toMatch(/translate:\s*none !important/);
    expect(reducedRule(".turn")).toMatch(/rotate:\s*none !important/);
    // The nav pop is a transition now: it ends at once with all the others.
    expect(css).toMatch(/\.nav-pop \{\s*transition: scale var\(--motion-base\) var\(--motion-ease\);/);
  });
});

describe("reduced motion: the Componentry ports and data-change motion", () => {
  const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

  it("times every new piece with the shared tokens and curve, so they stop too", () => {
    for (const name of ["morph-out", "morph-in"]) {
      expect(css).toMatch(
        new RegExp(`@utility ${name} \\{[^@]*opacity var\\(--motion-base\\) var\\(--motion-ease\\)`),
      );
    }
    expect(css).toMatch(/\.signature-stroke\s*\{[^}]*transition: stroke-dashoffset var\(--motion-slower\) var\(--motion-ease\)/);
    expect(css).toMatch(/\.signature-stroke\s*\{[^}]*transition-delay: calc\(var\(--i\) \* var\(--motion-stagger\)\)/);
    expect(css).toMatch(/\.hover-wipe\s*\{\s*transition: clip-path var\(--motion-base\) var\(--motion-ease\)/);
    expect(css).toMatch(/\.bar-segment\s*\{\s*transition: width var\(--motion-slow\) var\(--motion-ease\)/);
    expect(read("components/ui/orbit-card-stack.tsx")).toContain(
      "transition-transform duration-(--motion-medium) ease-motion",
    );
  });

  it("drops Text Morph's old layer entirely", () => {
    expect(read("components/ui/text-morph.tsx")).toContain("morph-out [grid-area:1/1] motion-reduce:hidden");
  });

  it("keeps the hover wipe inside a hover media query, desktop pointers only", () => {
    const at = css.indexOf("@media (hover: hover) and (pointer: fine)");
    expect(at).toBeGreaterThan(-1);
    expect(css.slice(at, at + 400)).toContain(".hover-wipe-host:hover .hover-wipe");
    // Outside it, the second line stays clipped away.
    expect(css).toMatch(/\.hover-wipe\s*\{\s*clip-path: inset\(0 100% 0 0\);\s*\}/);
  });

  it("uses no Framer Motion, opentype.js or runtime font", () => {
    for (const file of ["text-morph", "orbit-card-stack", "hover-transition", "signature"]) {
      const source = read(`components/ui/${file}.tsx`);
      expect(source).not.toMatch(/from "framer-motion"|from "opentype\.js"|https?:\/\//);
    }
    const pkg = JSON.parse(read("package.json"));
    expect(pkg.dependencies["framer-motion"]).toBeUndefined();
    expect(pkg.dependencies["opentype.js"]).toBeUndefined();
  });
});

describe("interruptible motion", () => {
  it("moves things with transitions; the only keyframes are the shake and the browser's page transition", () => {
    const names = [...css.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]).sort();
    expect(names).toEqual(["page-in", "page-out", "shake"]);
  });

  it("starts every entrance and exit from @starting-style, on the shared tokens and curve", () => {
    for (const name of [
      "enter-up",
      "enter-pop",
      "enter-fade",
      "enter-rise",
      "leave-fade",
      "leave-rise",
      "roll-up",
      "roll-down",
      "settle-bump",
      "ring-out",
    ]) {
      const start = css.indexOf(`@utility ${name} {`);
      expect(start, name).toBeGreaterThan(-1);
      const body = css.slice(start, css.indexOf("\n}", start));
      expect(body, name).toContain("@starting-style");
      expect(body, name).toMatch(/var\(--motion-(base|slow|fast)\)|var\(--enter-duration, var\(--motion-base\)\)/);
      expect(body, name).toContain("var(--motion-ease)");
    }
  });

  it("lets typing stop a shake mid-way", () => {
    const shake = readFileSync(join(process.cwd(), "components/use-shake.ts"), "utf8");
    expect(shake).toContain("onInput: () => setShaking(false)");
  });

  it("has one curve: Tailwind's default transition easing is the house curve", () => {
    expect(css).toContain("--default-transition-timing-function: cubic-bezier(0.2, 0.8, 0.2, 1);");
    const beziers = [...css.matchAll(/cubic-bezier\(([^)]*)\)/g)].map((m) => m[1].replace(/\s/g, ""));
    expect(new Set(beziers)).toEqual(new Set(["0.2,0.8,0.2,1"]));
    expect(css).not.toMatch(/\bease-in-out\b|\bease-in\b(?!-)|linear\(/);
  });

  it("staggers list rows 35ms apart", () => {
    expect(css).toMatch(/--motion-stagger-tight: 35ms;/);
  });
});

describe("trend charts", () => {
  const chart = readFileSync(join(process.cwd(), "components/ui/trend-chart.tsx"), "utf8");

  it("draws the line with a clip transition from @starting-style, on --motion-slow", () => {
    const start = css.indexOf(".trend-draw {");
    expect(start).toBeGreaterThan(-1);
    const body = css.slice(start, css.indexOf("\n}", start));
    expect(body).toContain("@starting-style");
    expect(body).toContain("transition: clip-path var(--motion-slow) var(--motion-ease)");
  });

  it("draws only after a navigation or a data change, never on a page load", () => {
    expect(chart).toContain("arrivedByNavigation(pathname)");
    expect(chart).toContain("const draw = opened || changed;");
    expect(chart).toContain('draw && "trend-draw"');
    // The headline counts up once, and only when the page was opened by a user action.
    expect(chart).toContain("useCountUpOnce(total, opened)");
  });

  it("has no glow, gradient or filter, and draws in amber", () => {
    expect(chart).not.toMatch(/gradient|filter|drop-shadow|blur|glow/i);
    expect(chart).toContain("stroke-amber-text");
  });
});
