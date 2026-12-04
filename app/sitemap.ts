import type { MetadataRoute } from "next";
import { PUBLISHED, SITE_URL } from "@/lib/site";

/*
 * The pages with content of their own. The rest (plans, calendar, paycheck,
 * subscriptions, your data) show only what's stored in the visitor's
 * browser, so a crawler would find them empty. lastModified is the
 * publication date, set by hand in lib/site.ts.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, lastModified: PUBLISHED, changeFrequency: "monthly", priority: 1 },
    {
      url: `${SITE_URL}/about`,
      lastModified: PUBLISHED,
      changeFrequency: "yearly",
      priority: 0.5,
    },
  ];
}
