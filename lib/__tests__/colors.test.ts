import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, cssVariables, luminance } from "@/lib/contrast";
import { THEME_PAGE_COLOR } from "@/lib/theme";

/*
 * The colour tokens in app/globals.css, both themes, against WCAG AA:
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
  ["ink", "surface-2"],
  ["ink", "active"],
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
  // The primary button, at rest and while hovered or pressed.
  ["on-amber", "amber"],
  ["on-amber", "amber-hover"],
  ["red", "surface"],
  ["red", "page"],
  ["red", "red-bg"],
  ["paid", "surface"],
  ["paid", "page"],
  ["paid", "green-bg"],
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
  ["green", "surface"],
  ["green", "page"],
  ["badge", "surface"],
  ["flow-loans", "surface"],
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

describe("the palette", () => {
  // motion-2's colours, kept on purpose: a bright green for paid and what's
  // left of a paycheck, and each provider in its own clear hue.
  it("keeps the paycheck green and the provider colours", () => {
    expect(light.green).toBe("#0e8a5f");
    expect(dark.green).toBe("#34c38f");
    expect(light["flow-income"]).toBe("#12a372");
    expect(dark["flow-income"]).toBe("#34c38f");
    expect(light["provider-affirm"]).toBe("#2563eb");
    expect(light["provider-klarna"]).toBe("#e8609a");
    expect(dark["provider-affirm"]).toBe("#5b8def");
    expect(dark["provider-klarna"]).toBe("#ff9bbf");
  });

  it("has no sage or warm off-white tokens left", () => {
    expect(css).not.toMatch(/--(?:color-)?(?:sage|surface-warm)\b/);
  });
});

describe("the chart's colours", () => {
  /** OKLab distance x100: about 2 is just noticeable, 7 is plainly another colour. */
  const lab = (hex: string) => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };
  const distance = (a: string, b: string) =>
    Math.hypot(...lab(a).map((v, i) => v - lab(b)[i])) * 100;
  const nodes = ["flow-income", "flow-bnpl", "flow-loans", "red", ...PROVIDERS.map((p) => `provider-${p}`)];

  it.each(Object.entries(themes))("%s: no two nodes or providers look alike", (_, t) => {
    nodes.forEach((a, i) =>
      nodes.slice(i + 1).forEach((b) =>
        expect(distance(color(t, a), color(t, b)), `${a} and ${b}`).toBeGreaterThan(7),
      ),
    );
  });
});

describe("no gradients", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? files(p) : /\.(tsx?|css)$/.test(n) ? [p] : [];
    });
  it("anywhere in the app's styles or components", () => {
    for (const file of [...files("app"), ...files("components")]) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/gradient\(/);
    }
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
    expect(constant("GREEN")).toBe(dark.green);
  });
});
