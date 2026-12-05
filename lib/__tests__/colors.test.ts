import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  contrastRatio,
  cssVariables,
  hexComments,
  luminance,
  over,
  parseColor,
  rgbToOklch,
  toHex,
} from "@/lib/contrast";
import { THEME_PAGE_COLOR } from "@/lib/theme";

/*
 * The colour tokens in app/globals.css, both themes. Every token is OKLCH,
 * with its hex fallback in a comment; both must agree. Contrast is WCAG AA:
 * 4.5:1 for text (including text on the hover, pressed and current-item
 * fills), 3:1 for field edges, focus outlines and meaningful graphics.
 * Light is :root; dark is :root plus its own overrides.
 */
const root = join(process.cwd());
const css = readFileSync(join(root, "app/globals.css"), "utf8");
const DARK = ':root[data-theme="dark"]';
const light = cssVariables(css, ":root");
const dark = { ...light, ...cssVariables(css, DARK) };
const themes = { light, dark };

/** A token's value, following var(--x) to the colour it names. */
function color(t: Record<string, string>, name: string): string {
  const v = t[name];
  const ref = /^var\(--([\w-]+)\)$/.exec(v);
  return ref ? color(t, ref[1]) : v;
}

const PROVIDERS = ["affirm", "zip", "afterpay", "klarna", "paypal", "sezzle", "other"];

const TEXT: [fg: string, bg: string][] = [
  ["ink", "page"],
  ["ink", "surface"],
  ["ink", "surface-warm"],
  ["ink", "surface-2"],
  ["ink", "active"],
  ["ink", "sidebar"],
  ["muted", "page"],
  ["muted", "surface"],
  ["muted", "surface-warm"],
  ["muted", "surface-2"],
  ["muted", "active"],
  ["muted", "sidebar"],
  ["nav", "sidebar"],
  ["nav", "active"],
  ["amber-text", "page"],
  ["amber-text", "surface"],
  ["amber-text", "surface-warm"],
  ["amber-text-strong", "amber-bg"],
  ["amber-text-strong", "surface-2"],
  // The primary button, at rest and while hovered or pressed.
  ["on-amber", "amber"],
  ["on-amber", "amber-hover"],
  ["red", "surface"],
  ["red", "page"],
  ["red", "red-bg"],
  ["paid", "surface"],
  ["paid", "page"],
  ["paid", "sage-bg"],
  ["on-paid", "paid"],
  ["hero-ink", "hero"],
  ["hero-muted", "hero"],
  ["hero-muted", "hero-chip"],
  ["hero-amber", "hero"],
  ...PROVIDERS.map((p): [string, string] => [`avatar-${p}-fg`, `avatar-${p}-bg`]),
];

const GRAPHIC: [fg: string, bg: string][] = [
  ["input-line", "surface"],
  // The focus outline, on every layer it can sit on.
  ["amber-text", "surface"],
  ["amber-text", "page"],
  ["amber-text", "surface-2"],
  ["amber-text", "active"],
  ["sage", "surface"],
  ["sage", "page"],
  ["badge", "surface"],
  ...PROVIDERS.map((p): [string, string] => [`provider-${p}`, "surface"]),
];

describe.each(Object.entries(themes))("%s theme", (_, t) => {
  it.each(TEXT)("%s on %s is at least 4.5:1", (fg, bg) => {
    expect(contrastRatio(color(t, fg), color(t, bg))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(GRAPHIC)("%s on %s is at least 3:1", (fg, bg) => {
    expect(contrastRatio(color(t, fg), color(t, bg))).toBeGreaterThanOrEqual(3);
  });

  it("steps each raised layer away from the page", () => {
    // Dark: page < sidebar < surface < surface-2 < active. Light: page darkest
    // of the three bases, cards lightest.
    const order =
      t === dark
        ? ["page", "sidebar", "surface", "surface-2", "active"]
        : ["active", "surface-2", "page", "sidebar", "surface"];
    const l = order.map((k) => luminance(color(t, k)));
    expect([...l].sort((a, b) => a - b)).toEqual(l);
  });
});

describe("the tokens", () => {
  const blocks = { ":root": light, [DARK]: cssVariables(css, DARK) };

  it("are OKLCH, each with a hex fallback comment that matches it", () => {
    for (const [selector, vars] of Object.entries(blocks)) {
      const comments = hexComments(css, selector);
      for (const [name, value] of Object.entries(vars)) {
        if (name.startsWith("motion-") || /^(flow-mix|.*shadow)$/.test(name)) continue;
        if (value === "transparent" || value.startsWith("var(")) continue;
        expect(value, `${selector} --${name}`).toMatch(/^oklch\(/);
        if (parseColor(value).a < 1) continue; // low-alpha edges: no fallback
        expect(comments[name], `${selector} --${name} hex comment`).toBe(toHex(value));
      }
    }
  });

  it("use no blue, purple or mint", () => {
    for (const [selector, vars] of Object.entries(blocks)) {
      for (const [name, value] of Object.entries(vars)) {
        if (!value.startsWith("oklch(")) continue;
        const { r, g, b } = parseColor(value);
        const [, C, H] = rgbToOklch(r, g, b);
        // Neutrals (Apple's greys carry a trace of hue) are fine; anything
        // with real colour stays out of mint (150°) through purple (330°).
        if (C < 0.03) continue;
        expect(H < 150 || H > 330, `${selector} --${name} hue ${H.toFixed(0)}`).toBe(true);
      }
    }
  });

  it("include sage for paid and positive, and the warm off-white", () => {
    expect(toHex(light.sage)).toBe("#6b7f5b");
    expect(toHex(light["surface-warm"])).toBe("#f8f6ee");
    expect(light["flow-income"]).toBe("var(--sage)");
  });
});

describe("no gradients, glass or blur", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? files(p) : /\.(tsx?|css)$/.test(n) ? [p] : [];
    });
  it("anywhere in the app's styles or components", () => {
    for (const file of [...files("app"), ...files("components")]) {
      const source = readFileSync(file, "utf8");
      // Visual blur only: element.blur() (dropping focus) is fine.
      expect(source, file).not.toMatch(
        /gradient\(|backdrop-blur|backdrop-filter|filter:\s*blur\(|\bblur-(?:xs|sm|md|lg|xl|2xl|3xl)\b/,
      );
    }
  });
});

describe("the page colours", () => {
  it("are the ones the brief asks for", () => {
    expect(toHex(light.page)).toBe("#f5f5f7");
    expect(toHex(light.ink)).toBe("#1d1d1f");
    expect(toHex(light.surface)).toBe("#ffffff");
    expect(toHex(dark.page)).toBe("#0a0a0b");
    // Dark edges are white at low opacity.
    expect(toHex({ ...parseColor(dark.line), a: 1 })).toBe("#ffffff");
    expect(parseColor(dark.line).a).toBeLessThanOrEqual(0.15);
  });

  it("match the browser toolbar colour and the link-preview card", () => {
    expect(THEME_PAGE_COLOR.light).toBe(toHex(light.page));
    expect(THEME_PAGE_COLOR.dark).toBe(toHex(dark.page));
    const og = readFileSync(join(root, "app/opengraph-image.tsx"), "utf8");
    const constant = (name: string) =>
      new RegExp(`const ${name} = "(#[0-9A-Fa-f]{6})"`).exec(og)?.[1].toLowerCase();
    expect(constant("PAGE")).toBe(toHex(dark.page));
    expect(constant("SURFACE")).toBe(toHex(dark.surface));
    expect(constant("SURFACE_2")).toBe(toHex(dark["surface-2"]));
    expect(constant("LINE")).toBe(toHex(over(dark.line, dark.surface)));
    expect(constant("INK")).toBe(toHex(dark.ink));
    expect(constant("MUTED")).toBe(toHex(dark.muted));
    expect(constant("SAGE")).toBe(toHex(dark.sage));
  });
});
