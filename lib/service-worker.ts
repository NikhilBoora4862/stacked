/*
 * The service worker's page side (components/service-worker.tsx): where it
 * lives and what to hand it on a first visit. Pure. The worker itself is
 * public/sw.js.
 */

/** The worker's URL for a build: a new build is a new URL, so an update. */
export function serviceWorkerUrl(build: string): string {
  return `/sw.js?v=${encodeURIComponent(build || "dev")}`;
}

/** Registered only in a production build, in a browser that supports it. */
export function shouldRegister(env: {
  production: boolean;
  supported: boolean;
}): boolean {
  return env.production && env.supported;
}

/** The most URLs one CACHE_URLS message carries (the worker caps it too). */
export const MAX_WARM_URLS = 200;

/**
 * What a first visit already loaded and the worker should keep: the page
 * itself and this origin's /_next/static files, each once, without the
 * #fragment. Nothing from other sites.
 */
export function urlsToWarm(
  resources: readonly string[],
  origin: string,
  pageUrl: string,
): string[] {
  const out = new Set<string>();
  const page = new URL(pageUrl);
  if (page.origin === origin) {
    page.hash = "";
    out.add(page.href);
  }
  for (const raw of resources) {
    let url: URL;
    try {
      url = new URL(raw, origin);
    } catch {
      continue;
    }
    if (url.origin !== origin || !url.pathname.startsWith("/_next/static/")) continue;
    url.hash = "";
    out.add(url.href);
    if (out.size >= MAX_WARM_URLS) break;
  }
  return [...out];
}

export const UPDATE_TOAST = { title: "Update available", action: "Reload" } as const;
