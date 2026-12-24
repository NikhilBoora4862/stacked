import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import sitemap from "@/app/sitemap";
import { PUBLISHED, SITE_URL } from "@/lib/site";
import {
  canonicalUrl,
  homeJsonLd,
  jsonLdScript,
  llmsTxt,
  PUBLIC_PAGES,
} from "@/lib/site-pages";

const ROUTES = [
  "/",
  "/plans",
  "/calendar",
  "/paycheck",
  "/check",
  "/subscriptions",
  "/loans",
  "/import",
  "/settings",
  "/account",
  "/account/delete",
  "/data",
  "/about",
  "/privacy",
];

/** Every app/**\/page.tsx, as its route. */
function pageFiles(dir = "app", base = ""): { route: string; file: string }[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pageFiles(path, `${base}/${name}`);
    return name === "page.tsx" ? [{ route: base || "/", file: path }] : [];
  });
}

describe("public pages", () => {
  it("the sitemap lists every public route on the live domain", () => {
    expect(sitemap().map((e) => e.url)).toEqual(
      ROUTES.map((r) => (r === "/" ? SITE_URL : SITE_URL + r)),
    );
    expect(SITE_URL).toBe("https://stackedtracker.vercel.app");
    for (const e of sitemap()) expect(e.lastModified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("every page sets its own canonical URL", () => {
    const pages = pageFiles();
    expect(pages.length).toBeGreaterThanOrEqual(11);
    for (const { route, file } of pages) {
      const source = readFileSync(file, "utf8");
      expect(source, file).toContain(`alternates: canonical("${route}")`);
    }
    expect(canonicalUrl("/")).toBe("https://stackedtracker.vercel.app");
    expect(canonicalUrl("/plans")).toBe("https://stackedtracker.vercel.app/plans");
  });

  it("llms.txt says what Stacked is, that data stays local, and lists the routes", () => {
    const text = llmsTxt();
    expect(text.startsWith("# Stacked\n")).toBe(true);
    expect(text).toMatch(/stored only in your own browser/);
    expect(text).toMatch(/never leaves the device/);
    for (const p of PUBLIC_PAGES) expect(text).toContain(`(${canonicalUrl(p.path)}): `);
  });

  it("describes the app and the site in JSON-LD", () => {
    const ld = homeJsonLd();
    const [app, site] = ld["@graph"];
    expect(app).toMatchObject({
      "@type": "SoftwareApplication",
      name: "Stacked",
      applicationCategory: "FinanceApplication",
      operatingSystem: "Web",
      offers: { "@type": "Offer", price: "0" },
      author: { "@type": "Person", name: "Nikhil Boora" },
    });
    expect(site).toMatchObject({
      "@type": "WebSite",
      url: SITE_URL,
      author: { name: "Nikhil Boora" },
    });
    // Safe inside a <script>: no raw "<".
    expect(jsonLdScript({ a: "</script>" })).not.toContain("<");
  });
});

describe("the build date", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("dates the sitemap and JSON-LD, and leaves the publication date alone", async () => {
    vi.stubEnv("STACKED_BUILD_DATE", "2027-02-03");
    vi.resetModules();
    const pages = await import("@/lib/site-pages");
    expect(pages.homeJsonLd()["@graph"][0]).toMatchObject({ datePublished: "2026-12-04", dateModified: "2027-02-03" });
    const map = (await import("@/app/sitemap")).default();
    expect(new Set(map.map((e) => e.lastModified))).toEqual(new Set(["2027-02-03"]));
  });

  it("is the day in New York, whatever the server's clock says", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-23T03:30:00Z") }); // 10:30 PM on the 22nd
    try {
      vi.stubEnv("STACKED_BUILD_DATE", undefined);
      vi.resetModules();
      const config = (await import("@/next.config")).default;
      expect(config.env?.STACKED_BUILD_DATE).toBe("2026-12-22");
    } finally {
      vi.useRealTimers();
    }
  });

  it("is the publication date outside a build", () => {
    expect(PUBLISHED).toBe("2026-12-04");
    for (const e of sitemap()) expect(e.lastModified).toBe(PUBLISHED);
  });
});

describe("icons at their conventional paths", () => {
  it("serves /apple-touch-icon.png from the same image as the generated apple-icon", () => {
    const route = readFileSync(join("app", "apple-touch-icon.png", "route.ts"), "utf8");
    expect(route).toContain('import AppleIcon from "../apple-icon"');
    expect(route).toMatch(/export function GET\(\)\s*\{\s*return AppleIcon\(\);/);
    expect(statSync(join("app", "favicon.ico")).isFile()).toBe(true);
  });
});

describe("the app icon's colours", () => {
  // An amber bar over two white ones on #131315, in all three files.
  const svg = readFileSync(join("app", "icon.svg"), "utf8");

  it("icon.svg: #131315 with 16px corners, one amber bar, two white", () => {
    const fills = [...svg.matchAll(/fill="(#[0-9A-Fa-f]{6})"/g)].map((m) => m[1].toUpperCase());
    expect(fills).toEqual(["#131315", "#F59E0B", "#FFFFFF", "#FFFFFF"]);
    expect(svg).toContain('rx="16"');
  });

  it("the apple touch icon uses the same colours", () => {
    const apple = readFileSync(join("app", "apple-icon.tsx"), "utf8");
    expect(apple).toContain('background: "#131315"');
    expect(apple.match(/color: "#F59E0B"/g)).toHaveLength(1);
    expect(apple.match(/color: "#FFFFFF"/g)).toHaveLength(2);
  });

  it("favicon.ico was rebuilt from them (its 48px image, pixel by pixel)", () => {
    const ico = readFileSync(join("app", "favicon.ico"));
    const count = ico.readUInt16LE(4);
    const entry = [...Array(count).keys()]
      .map((n) => 6 + 16 * n)
      .find((at) => ico[at] === 48)!;
    const png = ico.subarray(ico.readUInt32LE(entry + 12), ico.readUInt32LE(entry + 12) + ico.readUInt32LE(entry + 8));
    // One IDAT chunk, filter 0 on every row (scripts/make-favicon.mjs).
    let at = 8;
    let idat = Buffer.alloc(0);
    while (at < png.length) {
      const len = png.readUInt32BE(at);
      if (png.toString("ascii", at + 4, at + 8) === "IDAT") idat = png.subarray(at + 8, at + 8 + len);
      at += 12 + len;
    }
    const raw = inflateSync(idat);
    const px = (x: number, y: number) => {
      const o = y * (1 + 48 * 4) + 1 + x * 4;
      return [...raw.subarray(o, o + 4)];
    };
    const k = 48 / 64; // icon units to pixels
    expect(px(Math.floor(32 * k), Math.floor(6 * k))).toEqual([0x13, 0x13, 0x15, 255]);
    expect(px(Math.floor(32 * k), Math.floor(20 * k))).toEqual([0xf5, 0x9e, 0x0b, 255]);
    expect(px(Math.floor(32 * k), Math.floor(32 * k))).toEqual([255, 255, 255, 255]);
    expect(px(Math.floor(32 * k), Math.floor(44 * k))).toEqual([255, 255, 255, 255]);
    expect(px(0, 0)[3]).toBe(0); // outside the rounded corner
  });
});
