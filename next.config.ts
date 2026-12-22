import type { NextConfig } from "next";

/**
 * Names this build for the service worker (/sw.js?v=…): the commit on
 * Vercel, the build time elsewhere. A new value means a new worker, which
 * is what offers "Update available".
 */
const buildId =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ??
  `local-${Date.now().toString(36)}`;

/**
 * The day this build was made, in New York (YYYY-MM-DD): "Updated" in the
 * footer and on About, and the dates search engines read (lib/site.ts).
 * Every deploy is a new build, so every deploy moves it. Kept in the
 * environment so the build's worker processes, which read this file again,
 * can't land on the next day at midnight.
 */
const buildDate = (process.env.STACKED_BUILD_DATE ??= new Intl.DateTimeFormat(
  "en-CA",
  { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" },
).format(new Date()));

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: buildId, STACKED_BUILD_DATE: buildDate },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
