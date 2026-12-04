import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, cssVariables, luminance } from "@/lib/contrast";
import { THEME_PAGE_COLOR } from "@/lib/theme";

/*
 * The colour tokens in app/globals.css, both themes, against WCAG AA: 4.5:1
 * for text, 3:1 for field edges, focus outlines and meaningful graphics.
 * Light is :root; dark is :root plus its own overrides.
 */
const root = join(process.cwd());
const css = readFileSync(join(root, "app/globals.css"), "utf8");
const light = cssVariables(css, ":root");
const dark = { ...light, ...cssVariables(css, ':root[data-theme="dark"]') };
const themes = { light, dark };

const TEXT: [fg: string, bg: string][] = [
  ["ink", "page"],
  ["ink", "surface"],
  ["ink", "surface-2"],
  ["ink", "sidebar"],
  ["muted", "page"],
  ["muted", "surface"],
  ["muted", "surface-2"],
  ["muted", "active"],
  ["muted", "sidebar"],
  ["nav", "sidebar"],
  ["nav", "active"],
  ["amber-text", "page"],
  ["amber-text", "surface"],
  ["amber-text-strong", "amber-bg"],
  ["amber-text-strong", "surface-2"],
  ["on-amber", "amber"],
  ["red", "surface"],
  ["red", "page"],
  ["red", "red-bg"],
  ["paid", "surface"],
  ["on-paid", "paid"],
  ["hero-ink", "hero"],
  ["hero-muted", "hero"],
  ["hero-muted", "hero-chip"],
  ["hero-amber", "hero"],
];

const GRAPHIC: [fg: string, bg: string][] = [
  ["input-line", "surface"],
  ["amber-text", "surface"],
  ["amber-text", "page"],
  ["green", "surface"],
  ["badge", "surface"],
];

describe.each(Object.entries(themes))("%s theme", (_, t) => {
  it.each(TEXT)("%s on %s is at least 4.5:1", (fg, bg) => {
    expect(contrastRatio(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(GRAPHIC)("%s on %s is at least 3:1", (fg, bg) => {
    expect(contrastRatio(t[fg], t[bg])).toBeGreaterThanOrEqual(3);
  });

  it("steps each raised layer away from the page", () => {
    // Dark: page < sidebar < surface < surface-2 < active. Light: page darkest
    // of the three bases, cards lightest.
    const order =
      t === dark
        ? ["page", "sidebar", "surface", "surface-2", "active"]
        : ["active", "surface-2", "page", "sidebar", "surface"];
    const l = order.map((k) => luminance(t[k]));
    expect([...l].sort((a, b) => a - b)).toEqual(l);
  });
});

describe("the page colours", () => {
  it("are the ones the brief asks for", () => {
    expect(light.page).toBe("#f6f5f2");
    expect(dark.page).toBe("#0a0a0b");
  });

  it("match the browser toolbar colour and the link-preview card", () => {
    expect(THEME_PAGE_COLOR.light).toBe(light.page);
    expect(THEME_PAGE_COLOR.dark).toBe(dark.page);
    const og = readFileSync(join(root, "app/opengraph-image.tsx"), "utf8");
    const constant = (name: string) =>
      new RegExp(`const ${name} = "(#[0-9A-Fa-f]{6})"`).exec(og)?.[1].toLowerCase();
    expect(constant("PAGE")).toBe(dark.page);
    expect(constant("SURFACE")).toBe(dark.surface);
    expect(constant("SURFACE_2")).toBe(dark["surface-2"]);
    expect(constant("LINE")).toBe(dark.line);
    expect(constant("INK")).toBe(dark.ink);
    expect(constant("MUTED")).toBe(dark.muted);
  });
});
