/*
 * Colour maths for checking the tokens in app/globals.css (see
 * lib/__tests__/colors.test.ts). Pure. Tokens are written in OKLCH
 * (`oklch(L C H)` or `oklch(L C H / alpha)`, L from 0 to 1); hex
 * (#rrggbb) is accepted too, for the few places that need it (the browser
 * toolbar colour, the link-preview card).
 */

export interface RGBA {
  /** sRGB channels, 0 to 1 (clamped to the sRGB gamut). */
  r: number;
  g: number;
  b: number;
  /** Opacity, 0 to 1. */
  a: number;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const toLinear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const toGamma = (c: number) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;

/** OKLCH (L 0–1, C, H in degrees) to sRGB, 0–1 per channel. */
export function oklchToRgb(L: number, C: number, H: number): [number, number, number] {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => clamp(toGamma(c))) as [number, number, number];
}

/** sRGB (0–1 per channel) to OKLCH: [L 0–1, C, H in degrees]. */
export function rgbToOklch(r: number, g: number, b: number): [number, number, number] {
  const [lr, lg, lb] = [r, g, b].map(toLinear);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, B);
  const H = C < 1e-4 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return [L, C, H];
}

/** Parses `#rrggbb` or `oklch(L C H[ / a])` (L as 0–1 or a percentage). */
export function parseColor(value: string): RGBA {
  const v = value.trim();
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(v);
  if (hex) {
    const [r, g, b] = hex.slice(1).map((h) => parseInt(h, 16) / 255);
    return { r, g, b, a: 1 };
  }
  const ok =
    /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+)(%?))?\s*\)$/i.exec(v);
  if (ok) {
    const L = Number(ok[1]) / (ok[2] ? 100 : 1);
    const [r, g, b] = oklchToRgb(L, Number(ok[3]), Number(ok[4]));
    const a = ok[5] === undefined ? 1 : Number(ok[5]) / (ok[6] ? 100 : 1);
    return { r, g, b, a };
  }
  throw new Error(`Not a #rrggbb or oklch() colour: ${value}`);
}

/** `fg` laid over `bg` (an opaque colour): what the eye sees. */
export function over(fg: string, bg: string): RGBA {
  const f = parseColor(fg);
  const b = parseColor(bg);
  const mix = (x: number, y: number) => x * f.a + y * (1 - f.a);
  return { r: mix(f.r, b.r), g: mix(f.g, b.g), b: mix(f.b, b.b), a: 1 };
}

/** #rrggbb for an opaque colour. */
export function toHex(c: RGBA | string): string {
  const { r, g, b } = typeof c === "string" ? parseColor(c) : c;
  return (
    "#" +
    [r, g, b].map((x) => Math.round(clamp(x) * 255).toString(16).padStart(2, "0")).join("")
  );
}

/** Relative luminance (WCAG 2) of an opaque colour. */
export function luminance(c: RGBA | string): number {
  const { r, g, b } = typeof c === "string" ? parseColor(c) : c;
  // WCAG's own threshold for the sRGB curve.
  const ch = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

/**
 * The WCAG contrast ratio, 1 to 21, of `fg` on `bg`. A translucent `fg`
 * (a low-alpha border) is laid over `bg` first.
 */
export function contrastRatio(fg: string, bg: string): number {
  const [hi, lo] = [luminance(over(fg, bg)), luminance(bg)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * The custom properties set in the first CSS block whose selector is exactly
 * `selector` (":root", ':root[data-theme="dark"]'), as name to value.
 * Values have their trailing comments removed.
 */
export function cssVariables(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`No ${selector} block`);
  const body = css.slice(start, css.indexOf("\n}", start));
  const vars: Record<string, string> = {};
  for (const m of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) vars[m[1]] = m[2].trim();
  return vars;
}

/**
 * The hex fallback comment after each colour token in a block
 * (`--page: oklch(...); /* #f5f5f7 *\/`), as name to hex.
 */
export function hexComments(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf("\n}", start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([\w-]+):\s*oklch\([^;]+;\s*\/\*\s*(#[0-9a-f]{6})/gi)) {
    out[m[1]] = m[2].toLowerCase();
  }
  return out;
}
