"use client";

import { useSyncExternalStore } from "react";
import { isDemoMode } from "@/lib/db";
import { exitDemo } from "@/lib/demo-mode";
import { motionDuration } from "@/lib/motion";

/*
 * Sample data (demo mode) for the controls that show it: the top-bar pill,
 * the phone's bar, Settings and the command palette. One state for all of
 * them, so pressing Exit anywhere collapses every one of them together.
 *
 *   "on"      sample data is loaded
 *   "exiting" Exit was pressed: the pill and bar collapse, then the page
 *             reloads on the user's own data
 *   "off"     the user's own data
 */
export type SampleDataState = "on" | "exiting" | "off";

let exiting = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function snapshot(): SampleDataState {
  if (exiting) return "exiting";
  return isDemoMode() ? "on" : "off";
}

/** "off" on the server and during hydration, then the real value. */
export function useSampleData(): SampleDataState {
  return useSyncExternalStore(subscribe, snapshot, () => "off");
}

/**
 * Leaves sample data. What it deletes is exitDemo's (lib/demo-mode.ts),
 * unchanged. The pill and bar collapse first (--motion-medium; at once
 * with reduced motion), then the page reloads: a full reload (not router.push) is
 * deliberate, as it drops live queries bound to the demo database
 * (lib/db.ts getDb()). Settings
 * reloads on itself, to say "Sample data is off."; anywhere else goes to
 * the dashboard, since the page may have shown a sample plan.
 */
export async function exitSampleData() {
  if (exiting) return;
  exiting = true;
  for (const listener of listeners) listener();
  await new Promise((r) => setTimeout(r, motionDuration("medium")));
  const destination =
    window.location.pathname === "/settings" ? "/settings" : "/";
  try {
    await exitDemo();
  } finally {
    window.location.assign(destination);
  }
}
