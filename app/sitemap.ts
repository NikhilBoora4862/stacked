import type { MetadataRoute } from "next";
import { UPDATED } from "@/lib/site";
import { canonicalUrl, PUBLIC_PAGES } from "@/lib/site-pages";

/*
 * Every public route (lib/site-pages.ts). Most show only what's stored in
 * the visitor's own browser, so a crawler sees each page's empty state and
 * its description. lastModified is the day of this build (lib/site.ts).
 * The plan pages under /plans/ need a plan id and aren't listed.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map((p) => ({
    url: canonicalUrl(p.path),
    lastModified: UPDATED,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));
}
