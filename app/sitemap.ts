import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/*
 * The pages with content of their own. The rest (plans, calendar, paycheck,
 * your data) show only what's stored in the visitor's browser, so a crawler
 * would find them empty.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, changeFrequency: "monthly", priority: 1 },
    { url: `${SITE_URL}/about`, changeFrequency: "yearly", priority: 0.5 },
  ];
}
