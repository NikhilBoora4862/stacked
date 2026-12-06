import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEMO_FLAG_KEY as DB_FLAG } from "@/lib/db";
import { DEMO_FLAG_KEY, SAMPLE_FLAG_SCRIPT } from "@/lib/sample-flag";

/*
 * Typography and layout rules from DESIGN.md (Type, Shape, Touch and safe
 * areas) that live in CSS and markup, checked at the source.
 */
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const css = read("app/globals.css");
const base = css.slice(css.indexOf("@layer base {"), css.indexOf("/* Reduced motion:"));

describe("type", () => {
  it("lines up every figure", () => {
    expect(base).toMatch(/html \{[^}]*font-variant-numeric: tabular-nums/);
  });

  it("sets body text at 1.5 and headings at 1.2, balanced and slightly tighter", () => {
    expect(base).toMatch(/body \{[^}]*line-height: 1\.5/);
    expect(base).toMatch(
      /:where\(h1, h2, h3, h4\) \{\s*line-height: 1\.2;\s*letter-spacing: -0\.01em;\s*text-wrap: balance;/,
    );
  });

  it("wraps running text pretty and caps paragraphs at 65ch", () => {
    expect(base).toMatch(/:where\(p, li, dd, figcaption, blockquote\) \{\s*text-wrap: pretty;/);
    expect(base).toMatch(/:where\(p\) \{\s*max-inline-size: 65ch;/);
  });

  it("opens small labels up slightly", () => {
    expect(base).toMatch(/\.text-\\\[13px\\\]\) \{\s*letter-spacing: 0\.01em;/);
  });
});

describe("touch and safe areas", () => {
  it("gives every control 44px each way on a coarse pointer", () => {
    const coarse = base.slice(base.indexOf("@media (pointer: coarse)"));
    expect(coarse).toMatch(/button,[\s\S]*min-block-size: 44px;\s*min-inline-size: 44px;/);
  });

  it("draws under the notch, so the insets are real", () => {
    expect(read("app/layout.tsx")).toContain('viewportFit: "cover"');
    expect(base).toMatch(/padding-inline: env\(safe-area-inset-left\) env\(safe-area-inset-right\)/);
  });

  it("pads the header, bottom nav and sheets by the insets", () => {
    for (const file of [
      "components/layout/phone-top-row.tsx",
      "components/layout/page-header.tsx",
      "components/layout/sidebar.tsx",
      "components/command-palette-dialogs.tsx",
    ]) {
      expect(read(file)).toContain("var(--safe-top)");
      expect(read(file)).not.toContain("env(safe-area-inset-top)");
    }
    expect(read("components/layout/bottom-nav.tsx")).toContain("env(safe-area-inset-bottom)");
    expect(read("components/bottom-sheet.tsx")).toContain("env(safe-area-inset-bottom");
  });

  it("pads the top by the inset, except under iOS's solid light status bar", () => {
    expect(base).toMatch(/:root \{\s*--safe-top: env\(safe-area-inset-top, 0px\);\s*\}/);
    expect(base).toMatch(/:root\[data-status-bar="default"\] \{\s*--safe-top: 0px;\s*\}/);
    // Nothing else keys the top padding off the status bar or the theme.
    expect(css.match(/data-status-bar/g)).toHaveLength(1);
  });
});

describe("no layout shift", () => {
  it("keeps the footer below the fold while a page loads", () => {
    expect(read("app/layout.tsx")).toMatch(/<main[^>]*className="min-h-dvh/);
  });

  it("gives the month link and its placeholder the same box", () => {
    const toolbar = read("components/layout/toolbar.tsx");
    expect(toolbar).toContain("<span aria-hidden className={MONTH_LINK_BOX} />");
    expect(read("components/layout/month-link.tsx")).toMatch(/MONTH_LINK_BOX, "gap-\[7px\]"/);
  });

  it("marks sample data on <html> before first paint", () => {
    expect(DB_FLAG).toBe(DEMO_FLAG_KEY);
    const run = (stored: string | null) => {
      const attrs = new Map<string, string>();
      const localStorage = { getItem: (k: string) => (k === DEMO_FLAG_KEY ? stored : null) };
      const document = { documentElement: { setAttribute: (k: string, v: string) => attrs.set(k, v) } };
      new Function("localStorage", "document", SAMPLE_FLAG_SCRIPT)(localStorage, document);
      return attrs.has("data-sample");
    };
    expect(run("1")).toBe(true);
    expect(run(null)).toBe(false);
    // Storage blocked (private mode): no throw, no flag.
    expect(() =>
      new Function("localStorage", "document", SAMPLE_FLAG_SCRIPT)(
        { getItem: () => { throw new Error("blocked"); } },
        {},
      ),
    ).not.toThrow();
    expect(css).toMatch(/html\[data-sample\] \.sample-pill-placeholder \{\s*display: flex;/);
  });
});
