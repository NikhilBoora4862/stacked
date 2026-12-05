"use client";

import { useEffect, useState } from "react";

/*
 * Loading what isn't needed to show the page later. Pieces that open on
 * demand (the command palette, the Add plan sheet, toasts, the bell's list,
 * the paycheck chart, backup tools) are split out with next/dynamic or
 * import(), so they aren't part of a route's first-load JavaScript. They
 * load when the browser is idle after the page is up, so the first time
 * someone opens one it's already there; or straight away if they reach for
 * it first.
 */

/** Runs `fn` once the browser is idle (or after `timeout` ms at most). */
export function whenIdle(fn: () => void, timeout = 2500): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(fn, { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(fn, 200);
  return () => window.clearTimeout(id);
}

/** True once the browser has been idle, or as soon as `now` is true. */
export function useIdleOrNow(now = false): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => whenIdle(() => setIdle(true)), []);
  return idle || now;
}

