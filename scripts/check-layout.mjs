#!/usr/bin/env node
/*
 * Layout check: opens every page in headless Chrome and fails if any of them
 * scrolls sideways (document.documentElement.scrollWidth wider than the
 * viewport) at 390px, with no data and with the sample data loaded.
 *
 *   npm run build && npx next start -p 3100 &
 *   node scripts/check-layout.mjs --base http://localhost:3100
 *
 * It also fails on a :hover style outside @media (hover: hover): on a phone
 * a tap would leave it stuck on. And if the paycheck flow chart is wider than
 * its card on a small tablet, with or without data.
 *
 * --audit also runs 1440px and a touch tablet (1180px with a coarse pointer,
 * like an iPad in landscape), light and dark, and reports tap targets under
 * 44px on touch screens and text under 11px (it reports; overflow and hover
 * fail).
 *
 * No dependencies: it drives the installed Chrome over the DevTools protocol
 * with Node's built-in WebSocket. Set CHROME_PATH to use another browser.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};

const BASE = option("--base", "http://localhost:3000").replace(/\/$/, "");
const AUDIT = flag("--audit");
const CHROME =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const EMPTY_PAGES = ["/", "/plans", "/plans/new", "/calendar", "/paycheck", "/check", "/subscriptions", "/loans", "/import", "/data", "/about", "/settings", "/account", "/account/reset", "/account/delete", "/privacy"];
const SAMPLE_PAGES = [
  "/",
  "/plans",
  "/plans?show=overdue",
  "/plans/view?id=demo-sneakers",
  "/plans/view?id=demo-laptop",
  "/plans/edit?id=demo-clothes",
  "/plans/new",
  "/calendar",
  "/paycheck",
  "/check",
  "/subscriptions",
  "/loans",
  "/loans/view?id=demo-mortgage",
  "/loans/view?id=demo-card",
  "/import",
  "/data",
  "/about",
  "/settings",
  "/account",
  "/account/delete",
  "/privacy",
  "/not-a-page",
];

/** Where the paycheck flow chart only just fits, or gives way to the bars. */
const CHART_WIDTHS = [640, 700, 767, 768, 1024];

const VIEWS = AUDIT
  ? [
      { width: 390, height: 844, scheme: "light" },
      { width: 390, height: 844, scheme: "dark" },
      { width: 1440, height: 900, scheme: "light" },
      { width: 1440, height: 900, scheme: "dark" },
      { width: 1180, height: 820, scheme: "light", touch: true },
      { width: 1180, height: 820, scheme: "dark", touch: true },
    ]
  : [{ width: 390, height: 844, scheme: "light" }];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// Chrome over the DevTools protocol
// ---------------------------------------------------------------------------

async function launchChrome() {
  const profile = mkdtempSync(join(tmpdir(), "stacked-check-"));
  const proc = spawn(
    CHROME,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--hide-scrollbars",
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    try {
      port = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0];
    } catch {
      await sleep(100);
    }
  }
  if (!port) throw new Error(`Chrome did not start (${CHROME})`);
  const { webSocketDebuggerUrl } = await (
    await fetch(`http://127.0.0.1:${port}/json/version`)
  ).json();
  return {
    url: webSocketDebuggerUrl,
    async close() {
      const exited = new Promise((r) => proc.once("exit", r));
      proc.kill();
      await exited;
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}

function connect(url) {
  const ws = new WebSocket(url);
  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method) {
      for (const l of listeners) l(msg);
    }
  };
  const ready = new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  return {
    ready,
    send(method, params = {}, sessionId) {
      const id = nextId++;
      ws.send(JSON.stringify({ id, method, params, sessionId }));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    },
    once(method, sessionId) {
      return new Promise((resolve) => {
        const l = (msg) => {
          if (msg.method === method && msg.sessionId === sessionId) {
            listeners.delete(l);
            resolve(msg.params);
          }
        };
        listeners.add(l);
      });
    },
    close: () => ws.close(),
  };
}

async function openPage(cdp) {
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  const send = (method, params) => cdp.send(method, params, sessionId);
  await send("Page.enable");
  await send("Runtime.enable");

  return {
    async view({ width, height, scheme, touch }) {
      // Phones, and the touch tablet: a coarse pointer and no hover.
      const mobile = touch || width < 768;
      await send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: mobile ? 3 : 1,
        mobile,
      });
      await send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
      await send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-color-scheme", value: scheme }],
      });
    },
    async goto(path) {
      const loaded = cdp.once("Page.loadEventFired", sessionId);
      await send("Page.navigate", { url: BASE + path });
      await loaded;
      // Client-only pages read IndexedDB after load; let them settle.
      await sleep(1200);
    },
    async eval(fn, ...fnArgs) {
      const { result, exceptionDetails } = await send("Runtime.evaluate", {
        expression: `(${fn})(...${JSON.stringify(fnArgs)})`,
        awaitPromise: true,
        returnByValue: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description);
      return result.value;
    },
  };
}

// ---------------------------------------------------------------------------
// Checks (run inside the page)
// ---------------------------------------------------------------------------

function measureOverflow() {
  const doc = document.documentElement;
  const offenders = [];
  if (doc.scrollWidth > window.innerWidth) {
    for (const el of document.body.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.right > window.innerWidth + 1 && r.width > 0) {
        offenders.push(
          `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} right=${Math.round(r.right)}`,
        );
        if (offenders.length >= 5) break;
      }
    }
  }
  return { scrollWidth: doc.scrollWidth, viewport: window.innerWidth, offenders };
}

/*
 * Every :hover style must sit inside @media (hover: hover), either around
 * the rule or nested in it (Tailwind's hover: variant nests the media
 * query inside the &:hover rule). Returns the selectors that don't.
 */
function hoverOutsideMedia() {
  const offenders = new Set();
  const isHoverMedia = (rule) =>
    rule instanceof CSSMediaRule && /\(\s*hover\s*:\s*hover\s*\)/.test(rule.conditionText ?? rule.media.mediaText);
  const walk = (rules, hoverSelector, inHoverMedia, path) => {
    for (const rule of rules) {
      const media = isHoverMedia(rule);
      if (rule instanceof CSSStyleRule) {
        const hover = hoverSelector || rule.selectorText.includes(":hover");
        const where = `${path}${rule.selectorText}`;
        if (hover && !inHoverMedia && rule.style.length > 0) offenders.add(where);
        if (rule.cssRules) walk(rule.cssRules, hover, inHoverMedia, `${where} `);
      } else if (rule.constructor.name === "CSSNestedDeclarations") {
        if (hoverSelector && !inHoverMedia && rule.style.length > 0) {
          offenders.add(path.trim());
        }
      } else if (rule.cssRules) {
        walk(rule.cssRules, hoverSelector, inHoverMedia || media, path);
      }
    }
  };
  for (const sheet of document.styleSheets) {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // another origin's sheet: not ours
    }
    walk(rules, false, false, "");
  }
  return [...offenders].slice(0, 10);
}

function audit(phone) {
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none" && !el.closest("[inert],[aria-hidden=true]");
  };
  const name = (el) =>
    (el.getAttribute("aria-label") || el.textContent || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40);

  /*
   * The area a tap lands on: the element, grown by an absolutely positioned
   * ::after (the app's way of enlarging a hit area, e.g. a row-wide link or
   * a switch's 46px band) and by a <label> wrapping a field.
   */
  const hitBox = (el) => {
    const r = el.getBoundingClientRect();
    let box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    const grow = (o) => {
      box = {
        left: Math.min(box.left, o.left),
        top: Math.min(box.top, o.top),
        right: Math.max(box.right, o.right),
        bottom: Math.max(box.bottom, o.bottom),
      };
    };
    const after = getComputedStyle(el, "::after");
    if (after.content !== "none" && after.position === "absolute") {
      let cb = el;
      while (cb && cb !== document.body && getComputedStyle(cb).position === "static") {
        cb = cb.parentElement;
      }
      const c = (cb ?? document.body).getBoundingClientRect();
      const px = (v) => (v === "auto" ? null : parseFloat(v));
      const [t, rt, b, l] = [after.top, after.right, after.bottom, after.left].map(px);
      if ([t, rt, b, l].every((v) => v !== null)) {
        grow({ left: c.left + l, top: c.top + t, right: c.right - rt, bottom: c.bottom - b });
      }
    }
    const label = el.closest("label");
    if (label) grow(label.getBoundingClientRect());
    return { width: box.right - box.left, height: box.bottom - box.top };
  };

  const small = [];
  if (phone) {
    const selector =
      'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=switch],[role=radio],[role=gridcell][tabindex],[tabindex="0"]';
    for (const el of document.querySelectorAll(selector)) {
      if (!visible(el) || el.disabled) continue;
      // Links inside running text are exempt (WCAG 2.5.8 inline exception),
      // unless an ::after grows their hit area: then it's measured.
      if (
        el.tagName === "A" &&
        getComputedStyle(el).display === "inline" &&
        getComputedStyle(el, "::after").position !== "absolute"
      ) continue;
      // Visually hidden until focused (the skip link): not a tap target.
      if (el.matches(".sr-only:not(:focus)")) continue;
      // The paycheck flow chart's ribbons and nodes (data-flow-item in
      // paycheck-flow-card.tsx) are parts of a figure, not controls. They
      // are focusable so a keyboard can read each one, and a tap only
      // highlights it: the same figures are in the text labels beside
      // the chart (and the screen-reader table), so nothing needs the tap.
      // Their labels must stay plain text; see below.
      if (el.closest("[data-flow-item]")) continue;
      const r = hitBox(el);
      if (r.height < 44 || r.width < 44) {
        small.push(`${name(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
    }
  }

  // The chart's text labels: interactive ones would have to be 44px
  // targets, so each must ignore the pointer.
  if (phone) {
    for (const t of document.querySelectorAll("[data-flow-item] text")) {
      if (!visible(t) || getComputedStyle(t).pointerEvents === "none") continue;
      const r = t.getBoundingClientRect();
      if (r.height < 44 || r.width < 44) {
        small.push(`chart label "${t.textContent.trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
    }
  }

  const tiny = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || !node.textContent.trim() || !visible(el)) continue;
    if (el.closest(".sr-only")) continue;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 11) tiny.add(`"${node.textContent.trim().slice(0, 30)}" ${size}px`);
  }
  return { small: [...new Set(small)], tiny: [...tiny] };
}

/** Null if the paycheck flow chart fits its card. On the landing page it can't be scrolled. */
function chartCutOff() {
  const box = document.querySelector('[aria-label="Paycheck flow chart"]');
  return box && box.scrollWidth > box.clientWidth ? `${box.scrollWidth} > ${box.clientWidth}` : null;
}

// ---------------------------------------------------------------------------

async function loadSampleData(page) {
  await page.goto("/");
  const clicked = await page.eval(() => {
    const button = [...document.querySelectorAll("button")].find((b) =>
      b.textContent.includes("Try with sample data"),
    );
    button?.click();
    return Boolean(button);
  });
  if (!clicked) throw new Error('No "Try with sample data" button on /');
  await sleep(2500);
}

async function main() {
  const chrome = await launchChrome();
  const cdp = connect(chrome.url);
  await cdp.ready;
  const page = await openPage(cdp);
  const failures = [];
  const reports = [];
  let hoverChecked = false;

  try {
    for (const view of VIEWS) {
      await page.view(view);
      for (const [state, pages] of [
        ["no data", EMPTY_PAGES],
        ["sample data", SAMPLE_PAGES],
      ]) {
        if (state === "sample data") await loadSampleData(page);
        for (const path of pages) {
          await page.goto(path);
          const label = `${view.width}px${view.touch ? " touch" : ""} ${view.scheme}, ${state}, ${path}`;
          const o = await page.eval(measureOverflow);
          // The stylesheets are the same on every page: check them once.
          if (!hoverChecked) {
            hoverChecked = true;
            const stuck = await page.eval(hoverOutsideMedia);
            if (stuck.length) {
              failures.push(`:hover outside @media (hover: hover):\n    ${stuck.join("\n    ")}`);
            }
            console.log(`${stuck.length ? "FAIL" : "ok  "} every :hover style is inside @media (hover: hover)`);
          }
          if (o.scrollWidth > o.viewport) {
            failures.push(`${label}: scrollWidth ${o.scrollWidth} > ${o.viewport}\n    ${o.offenders.join("\n    ")}`);
          }
          if (AUDIT) {
            const a = await page.eval(audit, view.touch || view.width < 768);
            if (a.small.length) reports.push(`${label}: tap targets under 44px: ${a.small.join("; ")}`);
            if (a.tiny.length) reports.push(`${label}: text under 11px: ${a.tiny.join("; ")}`);
          }
          console.log(`${o.scrollWidth > o.viewport ? "FAIL" : "ok  "} ${label}`);
        }
        if (view === VIEWS[0]) {
          for (const width of CHART_WIDTHS) {
            await page.view({ ...view, width });
            await page.goto("/");
            const cut = await page.eval(chartCutOff);
            const label = `${width}px, ${state}, /, the paycheck flow chart fits its card`;
            if (cut) failures.push(`${label}: ${cut}`);
            console.log(`${cut ? "FAIL" : "ok  "} ${label}`);
          }
          await page.view(view);
        }
        // Back to a clean slate for the next view.
        await page.eval(async () => {
          localStorage.clear();
          for (const db of await indexedDB.databases()) indexedDB.deleteDatabase(db.name);
        });
      }
    }
  } finally {
    cdp.close();
    await chrome.close();
  }

  if (reports.length) console.log(`\nAudit:\n  ${reports.join("\n  ")}`);
  if (failures.length) {
    console.error(`\n${failures.length} failure(s):\n  ${failures.join("\n  ")}`);
    process.exit(1);
  }
  console.log("\nNo page scrolls sideways, the flow chart fits, and every hover style needs a hover.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
