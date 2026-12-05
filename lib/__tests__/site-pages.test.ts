import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { SITE_URL } from "@/lib/site";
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
  "/subscriptions",
  "/settings",
  "/data",
  "/about",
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

describe("icons at their conventional paths", () => {
  it("serves /apple-touch-icon.png from the same image as the generated apple-icon", () => {
    const route = readFileSync(join("app", "apple-touch-icon.png", "route.ts"), "utf8");
    expect(route).toContain('import AppleIcon from "../apple-icon"');
    expect(route).toMatch(/export function GET\(\)\s*\{\s*return AppleIcon\(\);/);
    expect(statSync(join("app", "favicon.ico")).isFile()).toBe(true);
  });
});
