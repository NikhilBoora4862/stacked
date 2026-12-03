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
    expect(reducedRule(".nav-pop")).toMatch(/animation:\s*none !important/);
  });
});
