/*
 * Stacked's service worker, written by hand (no library). It lets the app
 * open offline: every plan and payment already lives in this browser's
 * IndexedDB, so all a visit needs is the page and its scripts.
 *
 * - Registered by components/service-worker.tsx, in production builds only,
 *   as /sw.js?v=<build>. A new deploy registers a new URL, so the browser
 *   installs a new worker, and the version names its caches.
 * - Install caches the offline page. The new worker then waits: it only
 *   takes over when the page posts SKIP_WAITING, which happens when someone
 *   taps Reload on the "Update available" toast. Never on its own.
 * - Activate deletes every Stacked cache from other versions.
 * - /_next/static/* (hashed, never changes): cache first.
 * - Page navigations: network first, saving each page; offline, the saved
 *   page (ignoring ?query), else the offline page. An account page is saved
 *   without its ?query, which can hold a sign-in link's one-time code.
 * - Everything else (analytics, RSC requests, other sites) is left alone.
 * - CACHE_URLS: the page sends what it loaded before this worker was in
 *   control (the first visit), so that visit works offline too.
 *
 * Nothing here sends data anywhere; it only keeps copies of the app's own
 * files.
 */

const VERSION = new URL(self.location.href).searchParams.get("v") || "dev";
const PREFIX = "stacked-";
const STATIC_CACHE = `${PREFIX}static-${VERSION}`;
const PAGES_CACHE = `${PREFIX}pages-${VERSION}`;
const OFFLINE_URL = "/offline.html";

/** Which strategy a request gets: "static", "page" or null (left alone). */
function routeFor(request) {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return null;
  if (url.pathname.startsWith("/_next/static/")) return "static";
  if (request.mode === "navigate") return "page";
  return null;
}

/** Only whole, same-origin, successful responses are worth keeping. */
function cacheable(response) {
  return !!response && response.ok && response.status === 200 && response.type === "basic";
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (cacheable(response)) await cache.put(request, response.clone());
  return response;
}

/** Pages whose address can hold a one-time code: saved without its ?query. */
const isAccountPage = (url) => /^\/account(\/|$)/.test(url.pathname);

async function networkFirst(request) {
  const cache = await caches.open(PAGES_CACHE);
  const url = new URL(request.url);
  const key = isAccountPage(url) ? url.origin + url.pathname : request;
  try {
    const response = await fetch(request);
    if (cacheable(response)) await cache.put(key, response.clone());
    return response;
  } catch {
    const saved =
      (await cache.match(request)) ||
      (await cache.match(request, { ignoreSearch: true }));
    if (saved) return saved;
    const offline = await caches.match(OFFLINE_URL);
    return offline || Response.error();
  }
}

/** Saves URLs the page loaded before this worker controlled it. */
async function cacheUrls(urls) {
  const statics = await caches.open(STATIC_CACHE);
  const pages = await caches.open(PAGES_CACHE);
  await Promise.all(
    urls.map(async (raw) => {
      try {
        const url = new URL(raw, self.location.origin);
        if (url.origin !== self.location.origin) return;
        if (isAccountPage(url)) url.search = "";
        const isStatic = url.pathname.startsWith("/_next/static/");
        const cache = isStatic ? statics : pages;
        if (isStatic && (await cache.match(url.href))) return;
        const response = await fetch(url.href, { credentials: "same-origin" });
        if (cacheable(response)) await cache.put(url.href, response);
      } catch {
        // Offline or gone: it'll be saved the next time it loads.
      }
    }),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(PAGES_CACHE).then((cache) => cache.add(OFFLINE_URL)),
  );
  // No skipWaiting() here: an update waits for the user's Reload.
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, PAGES_CACHE]);
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(PREFIX) && !keep.has(name))
          .map((name) => caches.delete(name)),
      );
      // The first worker takes the open page at once, so a first visit can
      // be saved for offline. (An update only activates after Reload.)
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const route = routeFor(event.request);
  if (route === "static") event.respondWith(cacheFirst(event.request));
  else if (route === "page") event.respondWith(networkFirst(event.request));
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
  } else if (data.type === "CACHE_URLS" && Array.isArray(data.urls)) {
    event.waitUntil(cacheUrls(data.urls.slice(0, 200)));
  }
});
