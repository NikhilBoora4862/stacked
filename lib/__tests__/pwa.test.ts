import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import manifest from "@/app/manifest";
import {
  MAX_WARM_URLS,
  serviceWorkerUrl,
  shouldRegister,
  UPDATE_TOAST,
  urlsToWarm,
} from "@/lib/service-worker";

const ORIGIN = "https://stackedtracker.vercel.app";

/** A token's value in one theme's block of globals.css. */
function token(name: string, theme: "light" | "dark"): string {
  const css = readFileSync("app/globals.css", "utf8");
  const light = css.indexOf(":root {");
  const dark = css.indexOf(':root[data-theme="dark"] {', light);
  const block = theme === "light" ? css.slice(light, dark) : css.slice(dark);
  const m = new RegExp(`--${name}:\\s*([^;]+);`).exec(block);
  if (!m) throw new Error(`no --${name} in ${theme}`);
  return m[1].trim().toLowerCase();
}

/** Width, height and RGBA pixels of an 8-bit RGBA PNG (what the script writes). */
function readPng(path: string) {
  const buf = readFileSync(path);
  expect(buf.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  let offset = 8;
  let width = 0;
  let height = 0;
  const idat: Buffer[] = [];
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      expect([data[8], data[9]]).toEqual([8, 6]);
    }
    if (type === "IDAT") idat.push(data);
    offset += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const pixel = (x: number, y: number) => {
    const row = y * (width * 4 + 1);
    expect(raw[row]).toBe(0); // filter: none
    const o = row + 1 + x * 4;
    return [raw[o], raw[o + 1], raw[o + 2], raw[o + 3]];
  };
  return { width, height, pixel };
}

describe("the web app manifest", () => {
  const m = manifest();

  it("names the app and opens it standalone at /", () => {
    expect(m).toMatchObject({
      name: "Stacked",
      short_name: "Stacked",
      display: "standalone",
      start_url: "/",
      scope: "/",
    });
  });

  it("uses motion-2's dark page colour for the theme and the splash", () => {
    expect(m.theme_color).toBe(token("page", "dark"));
    expect(m.background_color).toBe(token("page", "dark"));
    expect(m.theme_color).toBe("#0a0a0b");
  });

  it("has 192, 512 and a maskable 512 icon, each a real file of that size", () => {
    expect(m.icons?.map((i) => [i.sizes, i.purpose])).toEqual([
      ["192x192", "any"],
      ["512x512", "any"],
      ["512x512", "maskable"],
    ]);
    for (const icon of m.icons ?? []) {
      const png = readPng(`public${icon.src}`);
      expect(`${png.width}x${png.height}`).toBe(icon.sizes);
      expect(icon.type).toBe("image/png");
    }
  });
});

describe("the app icons", () => {
  const AMBER = [0xf5, 0x9e, 0x0b, 255];
  const WHITE = [255, 255, 255, 255];
  const DARK = [0x13, 0x13, 0x15, 255];

  it("draw the amber bar over two white ones on #131315, like app/icon.svg", () => {
    for (const size of [192, 512]) {
      const { pixel } = readPng(`public/icons/icon-${size}.png`);
      const at = (x: number, y: number) => pixel(Math.floor((x / 64) * size), Math.floor((y / 64) * size));
      expect(at(32, 20)).toEqual(AMBER);
      expect(at(32, 32)).toEqual(WHITE);
      expect(at(32, 44)).toEqual(WHITE);
      expect(at(32, 26)).toEqual(DARK);
      // Rounded corners: the corner itself is transparent.
      expect(pixel(0, 0)[3]).toBe(0);
    }
  });

  it("the maskable icon fills the square and keeps the bars inside the safe zone", () => {
    const { pixel, width } = readPng("public/icons/icon-maskable-512.png");
    expect(pixel(0, 0)).toEqual(DARK);
    expect(pixel(width - 1, width - 1)).toEqual(DARK);
    expect(pixel(256, 256)).toEqual(WHITE);
    // Nothing but background outside a circle 40% of the size in radius.
    for (let y = 0; y < width; y += 4) {
      for (let x = 0; x < width; x += 4) {
        const r = Math.hypot(x + 0.5 - 256, y + 0.5 - 256);
        if (r > 0.4 * 512) expect(pixel(x, y)).toEqual(DARK);
      }
    }
  });
});

describe("the iPhone home-screen tags", () => {
  const layout = readFileSync("app/layout.tsx", "utf8");

  it("asks for full screen, the black status bar and the title", () => {
    expect(layout).toMatch(
      /appleWebApp: \{ capable: true, title: "Stacked", statusBarStyle: "black" \}/,
    );
    expect(layout).toContain('"apple-mobile-web-app-capable": "yes"');
  });

  it("registers the service worker from the layout", () => {
    expect(layout).toContain("<ServiceWorker />");
  });
});

describe("registering the worker", () => {
  it("names each build's worker by its own URL", () => {
    expect(serviceWorkerUrl("abc123")).toBe("/sw.js?v=abc123");
    expect(serviceWorkerUrl("a b")).toBe("/sw.js?v=a%20b");
    expect(serviceWorkerUrl("")).toBe("/sw.js?v=dev");
  });

  it("registers in production builds only, where it's supported", () => {
    expect(shouldRegister({ production: true, supported: true })).toBe(true);
    expect(shouldRegister({ production: false, supported: true })).toBe(false);
    expect(shouldRegister({ production: true, supported: false })).toBe(false);
  });

  it("the component checks for a production build before registering", () => {
    const src = readFileSync("components/service-worker.tsx", "utf8");
    expect(src).toContain('production: process.env.NODE_ENV === "production"');
    // Only the toast's Reload posts SKIP_WAITING.
    expect(src.match(/postMessage\(\{ type: "SKIP_WAITING" \}\)/g)).toHaveLength(1);
    expect(src.indexOf('type: "SKIP_WAITING"')).toBeGreaterThan(src.indexOf("showActionToast("));
    expect(UPDATE_TOAST).toEqual({ title: "Update available", action: "Reload" });
  });

  it("hands a first visit's page and static files to the worker, nothing else", () => {
    const urls = urlsToWarm(
      [
        `${ORIGIN}/_next/static/chunks/a.js`,
        `${ORIGIN}/_next/static/chunks/a.js`,
        `${ORIGIN}/_next/static/media/manrope.woff2#x`,
        `${ORIGIN}/_vercel/insights/script.js`,
        "https://example.com/_next/static/chunks/evil.js",
        "not a url ::",
      ],
      ORIGIN,
      `${ORIGIN}/calendar?month=2026-12#day`,
    );
    expect(urls).toEqual([
      `${ORIGIN}/calendar?month=2026-12`,
      `${ORIGIN}/_next/static/chunks/a.js`,
      `${ORIGIN}/_next/static/media/manrope.woff2`,
    ]);
  });

  it("caps what one message carries", () => {
    const many = Array.from({ length: 500 }, (_, i) => `${ORIGIN}/_next/static/chunks/${i}.js`);
    expect(urlsToWarm(many, ORIGIN, `${ORIGIN}/`)).toHaveLength(MAX_WARM_URLS);
  });
});

// ---------------------------------------------------------------------------
// public/sw.js, run against a fake Cache Storage and network.
// ---------------------------------------------------------------------------

type FakeResponse = { body: string; status: number; ok: boolean; type: string; clone(): FakeResponse };
const res = (body: string, { status = 200, type = "basic" } = {}): FakeResponse => ({
  body,
  status,
  ok: status >= 200 && status < 300,
  type,
  clone: () => res(body, { status, type }),
});
const req = (path: string, { mode = "no-cors", method = "GET", origin = ORIGIN } = {}) => ({
  url: new URL(path, origin).href,
  mode,
  method,
});

function loadWorker(version = "v2", existing: string[] = []) {
  const listeners: Record<string, (e: unknown) => void> = {};
  const store = new Map<string, Map<string, FakeResponse>>(existing.map((n) => [n, new Map()]));
  let online = true;
  const network = new Map<string, FakeResponse>();
  const fetchMock = vi.fn(async (r: { url: string } | string) => {
    const url = typeof r === "string" ? new URL(r, ORIGIN).href : r.url;
    if (!online) throw new TypeError("Failed to fetch");
    return network.get(url)?.clone() ?? res("not found", { status: 404 });
  });
  const keyOf = (r: { url: string } | string) => (typeof r === "string" ? new URL(r, ORIGIN).href : r.url);
  const caches = {
    open: async (name: string) => {
      if (!store.has(name)) store.set(name, new Map());
      const m = store.get(name)!;
      return {
        match: async (r: { url: string } | string, o?: { ignoreSearch?: boolean }) => {
          const url = keyOf(r);
          if (m.has(url)) return m.get(url)!.clone();
          if (o?.ignoreSearch) {
            for (const [k, v] of m) if (k.split("?")[0] === url.split("?")[0]) return v.clone();
          }
          return undefined;
        },
        put: async (r: { url: string } | string, response: FakeResponse) => void m.set(keyOf(r), response),
        add: async (path: string) => {
          const response = await fetchMock(path);
          if (!response.ok) throw new TypeError("bad response");
          m.set(keyOf(path), response);
        },
      };
    },
    keys: async () => [...store.keys()],
    delete: async (name: string) => store.delete(name),
    match: async (path: string) => {
      for (const m of store.values()) {
        const hit = m.get(keyOf(path));
        if (hit) return hit.clone();
      }
      return undefined;
    },
  };
  const self = {
    location: new URL(`/sw.js?v=${version}`, ORIGIN),
    addEventListener: (type: string, fn: (e: unknown) => void) => (listeners[type] = fn),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(async () => {}) },
  };
  const Response = { error: () => res("", { status: 0, type: "error" }) };
  const code = readFileSync("public/sw.js", "utf8");
  new Function("self", "caches", "fetch", "Response", code)(self, caches, fetchMock, Response);

  const waitEvent = async (type: string, extra: object = {}) => {
    let done: Promise<unknown> = Promise.resolve();
    listeners[type]({ ...extra, waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
  };
  const fetchEvent = async (request: ReturnType<typeof req>) => {
    let response: Promise<FakeResponse> | undefined;
    listeners.fetch({ request, respondWith: (p: Promise<FakeResponse>) => (response = p) });
    return response ? await response : undefined;
  };
  return {
    self,
    store,
    network,
    fetchMock,
    setOnline: (v: boolean) => (online = v),
    install: () => waitEvent("install"),
    activate: () => waitEvent("activate"),
    message: (data: unknown) => waitEvent("message", { data }),
    fetchEvent,
  };
}

describe("public/sw.js", () => {
  it("install saves the offline page under this version, and doesn't take over", async () => {
    const w = loadWorker("v2");
    w.network.set(`${ORIGIN}/offline.html`, res("offline page"));
    await w.install();
    expect([...w.store.get("stacked-pages-v2")!.keys()]).toEqual([`${ORIGIN}/offline.html`]);
    expect(w.self.skipWaiting).not.toHaveBeenCalled();
  });

  it("activate deletes other versions' caches, keeps its own and other apps', and claims the page", async () => {
    const w = loadWorker("v2", ["stacked-static-v1", "stacked-pages-v1", "stacked-static-v2", "someone-else"]);
    await w.activate();
    expect([...w.store.keys()].sort()).toEqual(["someone-else", "stacked-static-v2"]);
    expect(w.self.clients.claim).toHaveBeenCalled();
  });

  it("/_next/static/ is cache first", async () => {
    const w = loadWorker();
    const url = "/_next/static/chunks/app.js";
    w.network.set(`${ORIGIN}${url}`, res("v1 code"));
    expect((await w.fetchEvent(req(url)))?.body).toBe("v1 code");
    w.network.set(`${ORIGIN}${url}`, res("changed"));
    expect((await w.fetchEvent(req(url)))?.body).toBe("v1 code");
    expect(w.fetchMock).toHaveBeenCalledTimes(1);
    w.setOnline(false);
    expect((await w.fetchEvent(req(url)))?.body).toBe("v1 code");
  });

  it("doesn't keep a failed static response", async () => {
    const w = loadWorker();
    const missing = await w.fetchEvent(req("/_next/static/chunks/gone.js"));
    expect(missing?.status).toBe(404);
    expect(w.store.get("stacked-static-v2")?.size ?? 0).toBe(0);
  });

  it("pages are network first, saved for later", async () => {
    const w = loadWorker();
    w.network.set(`${ORIGIN}/`, res("dashboard v1"));
    expect((await w.fetchEvent(req("/", { mode: "navigate" })))?.body).toBe("dashboard v1");
    w.network.set(`${ORIGIN}/`, res("dashboard v2"));
    expect((await w.fetchEvent(req("/", { mode: "navigate" })))?.body).toBe("dashboard v2");
    w.setOnline(false);
    expect((await w.fetchEvent(req("/", { mode: "navigate" })))?.body).toBe("dashboard v2");
  });

  it("offline, a page saved with another ?query still opens", async () => {
    const w = loadWorker();
    w.network.set(`${ORIGIN}/calendar`, res("calendar"));
    await w.fetchEvent(req("/calendar", { mode: "navigate" }));
    w.setOnline(false);
    expect((await w.fetchEvent(req("/calendar?month=2027-01", { mode: "navigate" })))?.body).toBe("calendar");
  });

  it("never keeps a sign-in link's one-time code, and the page still opens offline", async () => {
    const w = loadWorker();
    const pages = () => [...w.store.get("stacked-pages-v2")!.keys()];
    for (const path of ["/account", "/account/reset"]) {
      w.network.set(`${ORIGIN}${path}?code=one-time`, res(path));
      w.network.set(`${ORIGIN}${path}`, res(path));
      expect((await w.fetchEvent(req(`${path}?code=one-time`, { mode: "navigate" })))?.body).toBe(path);
    }
    await w.message({ type: "CACHE_URLS", urls: [`${ORIGIN}/account?code=one-time`] });
    expect(pages()).toEqual([`${ORIGIN}/account`, `${ORIGIN}/account/reset`]);
    w.setOnline(false);
    expect((await w.fetchEvent(req("/account", { mode: "navigate" })))?.body).toBe("/account");
    expect((await w.fetchEvent(req("/account?code=another", { mode: "navigate" })))?.body).toBe("/account");
    // Any other page is saved as it was asked for.
    w.setOnline(true);
    w.network.set(`${ORIGIN}/accounting?month=2026-12`, res("not an account page"));
    await w.fetchEvent(req("/accounting?month=2026-12", { mode: "navigate" }));
    expect(pages()).toContain(`${ORIGIN}/accounting?month=2026-12`);
  });

  it("offline, a page never saved gets the offline page", async () => {
    const w = loadWorker();
    w.network.set(`${ORIGIN}/offline.html`, res("offline page"));
    await w.install();
    w.setOnline(false);
    expect((await w.fetchEvent(req("/about", { mode: "navigate" })))?.body).toBe("offline page");
  });

  it("with nothing saved at all, it fails like the network would", async () => {
    const w = loadWorker();
    w.setOnline(false);
    expect((await w.fetchEvent(req("/about", { mode: "navigate" })))?.type).toBe("error");
  });

  it("leaves other requests alone: posts, other sites, data requests", async () => {
    const w = loadWorker();
    expect(await w.fetchEvent(req("/", { mode: "navigate", method: "POST" }))).toBeUndefined();
    expect(await w.fetchEvent(req("/_next/static/x.js", { origin: "https://example.com" }))).toBeUndefined();
    expect(await w.fetchEvent(req("/?_rsc=abc", { mode: "cors" }))).toBeUndefined();
    expect(await w.fetchEvent(req("/_vercel/insights/script.js"))).toBeUndefined();
    expect(w.fetchMock).not.toHaveBeenCalled();
  });

  it("takes over only when the page says SKIP_WAITING", async () => {
    const w = loadWorker();
    await w.message({ type: "CACHE_URLS", urls: [] });
    await w.message({ type: "something" });
    await w.message(null);
    expect(w.self.skipWaiting).not.toHaveBeenCalled();
    await w.message({ type: "SKIP_WAITING" });
    expect(w.self.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it("CACHE_URLS saves a first visit's page and files, not other sites", async () => {
    const w = loadWorker();
    w.network.set(`${ORIGIN}/`, res("dashboard"));
    w.network.set(`${ORIGIN}/_next/static/chunks/a.js`, res("a"));
    await w.message({
      type: "CACHE_URLS",
      urls: [`${ORIGIN}/`, `${ORIGIN}/_next/static/chunks/a.js`, "https://example.com/x.js"],
    });
    expect([...w.store.get("stacked-pages-v2")!.keys()]).toEqual([`${ORIGIN}/`]);
    expect([...w.store.get("stacked-static-v2")!.keys()]).toEqual([`${ORIGIN}/_next/static/chunks/a.js`]);
    expect(w.fetchMock).toHaveBeenCalledTimes(2);
    w.setOnline(false);
    expect((await w.fetchEvent(req("/", { mode: "navigate" })))?.body).toBe("dashboard");
  });
});

describe("the offline page", () => {
  const html = readFileSync("public/offline.html", "utf8");

  it("is self-contained: no scripts, styles or fonts to fetch", () => {
    expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+href=|@import|url\(/);
  });

  it("uses the app's page and ink tokens in both themes", () => {
    for (const theme of ["light", "dark"] as const) {
      for (const name of ["page", "surface", "ink", "muted", "amber"]) {
        expect(html).toContain(`--${name}: ${token(name, theme)};`);
      }
    }
  });

  it("has the same fixed status bar tag as the app", () => {
    expect(html).toContain('<meta name="apple-mobile-web-app-status-bar-style" content="black">');
  });

  it("offers a 44px Try again and a way to the dashboard", () => {
    expect(html).toContain("min-height: 44px");
    expect(html).toContain("Try again");
    expect(html).toContain('href="/"');
  });
});
