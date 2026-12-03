"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { motionDuration } from "@/lib/motion";
import {
  HistoryTrail,
  isAppPage,
  linkDirection,
  shouldPageTransition,
  type NavDirection,
} from "@/lib/view-transition";

/*
 * Route changes with the View Transitions API: the old page fades and
 * slides 16px out, the new one slides in from the side you're moving
 * toward (globals.css, html[data-page-transition]). Only <main> and the
 * footer are named, and only for the moment of the transition, so the
 * shell stays put and nothing else gets a stacking context.
 *
 * Link clicks are caught here (capture phase, before next/link), the
 * browser's back and forward buttons by replaying their popstate inside
 * the transition, and code can call navigateWithTransition. A browser
 * without the API, reduced motion, Cmd/Ctrl-click, another site or a file
 * gets an ordinary navigation.
 */

let running = false;
/** The newest transition's number: only it clears the shared state. */
let latest = 0;
const waiters = new Set<{ path: string; resolve: () => void }>();
let shownPath: string | null = null;

/** True while a route change is animating (Settings skips its own fade). */
export function pageTransitionRunning(): boolean {
  return running;
}

function supported(): boolean {
  return (
    typeof document !== "undefined" &&
    typeof document.startViewTransition === "function" &&
    motionDuration("base") > 0
  );
}

/** Resolves once `path` has rendered (or after a timeout, so it never hangs). */
export function pageShown(path: string): Promise<void> {
  if (shownPath === path) return settle();
  return new Promise((resolve) => {
    const waiter = { path, resolve: () => settle().then(resolve) };
    waiters.add(waiter);
    setTimeout(() => {
      if (waiters.delete(waiter)) resolve();
    }, 1500);
  });
}

/**
 * A moment for the new page's stored data to arrive, so the new snapshot
 * is the page and not its loading skeleton (at most 300ms). Timers, not
 * requestAnimationFrame: the browser doesn't render (or run frames) while
 * a view transition waits for its update.
 */
function settle(): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now();
    const check = () => {
      const busy = document.querySelector("#main [aria-busy='true']");
      if (!busy || performance.now() - start > 300) resolve();
      else setTimeout(check, 16);
    };
    // One task for React to commit what it has.
    setTimeout(check, 0);
  });
}

/**
 * Runs `update` (which changes the route) as a page transition in
 * `direction`. A caller can name parts of its own before calling (the plan
 * link's morph) and clear them inside `update`.
 */
export function startPageTransition(
  direction: NavDirection,
  update: () => Promise<void>,
): void {
  const root = document.documentElement;
  const parts = [
    [document.getElementById("main"), "page"],
    [document.querySelector<HTMLElement>("body > div footer"), "page-footer"],
  ] as const;
  const id = ++latest;
  root.dataset.pageTransition = direction;
  for (const [el, name] of parts) if (el) el.style.viewTransitionName = name;
  running = true;
  const transition = document.startViewTransition(update);
  transition.finished
    .catch(() => {})
    .finally(() => {
      // A newer transition (a second click) owns the state now.
      if (id !== latest) return;
      running = false;
      delete root.dataset.pageTransition;
      for (const [el] of parts) if (el) el.style.viewTransitionName = "";
    });
}

type Router = ReturnType<typeof useRouter>;
let routerRef: Router | null = null;

/**
 * Navigates to `href` (an app path) with a page transition when it can,
 * otherwise as router.push does. For navigations from code: the command
 * palette, a saved form.
 */
export function navigateWithTransition(href: string, router: Router) {
  const to = new URL(href, window.location.href);
  const from = window.location.pathname;
  if (!supported() || to.pathname === from || !isAppPage(to.pathname)) {
    router.push(href);
    return;
  }
  startPageTransition(linkDirection(from, to.pathname), async () => {
    router.push(href);
    await pageShown(to.pathname);
  });
}

/** Mounted once in the root layout. */
export function PageTransitions() {
  const router = useRouter();
  const pathname = usePathname();
  const trail = useRef<HistoryTrail | null>(null);

  useEffect(() => {
    routerRef = router;
  }, [router]);

  // A route has rendered: wake whoever is waiting for it, and remember it.
  useEffect(() => {
    shownPath = pathname;
    for (const w of [...waiters]) {
      if (w.path === pathname) {
        waiters.delete(w);
        w.resolve();
      }
    }
    // Pages only: query changes (calendar months, plan tabs) stay on one.
    if (!trail.current) trail.current = new HistoryTrail(pathname);
    else trail.current.push(pathname);
  }, [pathname]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      // Links that run their own transition (PlanLink) or opt out.
      if (link.closest("[data-page-transition='manual']")) return;
      const to = new URL(link.href, window.location.href);
      const go = shouldPageTransition({
        supported: supported(),
        reducedMotion: motionDuration("base") === 0,
        button: e.button,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        defaultPrevented: e.defaultPrevented,
        opensElsewhere:
          (link.target !== "" && link.target !== "_self") ||
          link.hasAttribute("download"),
        sameOrigin: to.origin === window.location.origin,
        fromPath: window.location.pathname,
        toPath: to.pathname,
      });
      if (!go || !routerRef) return;
      // next/link sees defaultPrevented and leaves the navigation to us.
      e.preventDefault();
      const router = routerRef;
      const href = to.pathname + to.search + to.hash;
      startPageTransition(
        linkDirection(window.location.pathname, to.pathname),
        async () => {
          router.push(href);
          await pageShown(to.pathname);
        },
      );
    }

    let replaying = false;
    function onPopState(e: PopStateEvent) {
      if (replaying) return;
      const toPath = window.location.pathname;
      if (toPath === shownPath) return;
      const direction = trail.current?.traverse(toPath) ?? "back";
      if (!supported() || !isAppPage(toPath)) return;
      // Hold Next's handler until the old page is captured, then replay
      // the same event for it inside the transition.
      e.stopImmediatePropagation();
      const state = e.state;
      startPageTransition(direction, async () => {
        replaying = true;
        try {
          window.dispatchEvent(new PopStateEvent("popstate", { state }));
        } finally {
          replaying = false;
        }
        await pageShown(toPath);
      });
    }

    document.addEventListener("click", onClick, { capture: true });
    // Capture runs before next's own listener on the window.
    window.addEventListener("popstate", onPopState, { capture: true });
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      window.removeEventListener("popstate", onPopState, { capture: true });
    };
  }, []);

  return null;
}
