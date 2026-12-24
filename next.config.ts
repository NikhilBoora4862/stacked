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

/**
 * What a page may load, and who it may talk to: this site, the accounts
 * server if there is one, and Google's sign-in button if that's on. Code that
 * got in some other way (a bad dependency, say) can't load more of itself or
 * send anything to an address that isn't here. No other site can show Stacked
 * in a frame, so nobody can be tricked into pressing its buttons.
 *
 * Inline scripts stay allowed: Next writes some into every page, and telling
 * them apart (a nonce) would mean making every page again for every visit.
 */
function contentSecurityPolicy(): string {
  const accounts = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const server = URL.canParse(accounts) ? new URL(accounts).origin : "";
  // developers.google.com/identity/gsi/web/guides/get-google-api-clientid
  const google = (path: string) =>
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ? `https://accounts.google.com/gsi/${path}` : "";
  const rules = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", google("client")],
    "style-src": ["'self'", "'unsafe-inline'", google("style")],
    "img-src": ["'self'", "data:", "blob:"],
    "connect-src": ["'self'", server, google("")],
    "frame-src": [google("") || "'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'none'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(rules)
    .map(([rule, sources]) => [rule, ...sources.filter(Boolean)].join(" "))
    .join("; ");
}

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: buildId, STACKED_BUILD_DATE: buildDate },
  headers: async () =>
    // `next dev` needs eval and a socket of its own.
    process.env.NODE_ENV === "production"
      ? [
          {
            source: "/:path*",
            headers: [
              { key: "Content-Security-Policy", value: contentSecurityPolicy() },
              { key: "X-Frame-Options", value: "DENY" },
              { key: "X-Content-Type-Options", value: "nosniff" },
              { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
            ],
          },
        ]
      : [],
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
