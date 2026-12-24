"use client";

import { useSyncExternalStore } from "react";
import { browserStorage, isDemoMode } from "@/lib/db";
import type { SyncStatus } from "@/lib/sync-text";

/*
 * Where sync stands, for the pages that show it. Kept apart from sync
 * itself (start-sync.ts), which only loads on a device with an account.
 */

let status: SyncStatus = { phase: "starting" };
/** When that was. Coming back to the page syncs, so it's never long ago. */
let publishedAt = 0;
const listeners = new Set<() => void>();

export function setSyncStatus(next: SyncStatus): void {
  status = next;
  publishedAt = Date.now();
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(subscribe, () => status, () => status);
}

/** The time to read "today" against, in the status's own words. */
export function useStatusTime(): number {
  return useSyncExternalStore(subscribe, () => publishedAt, () => publishedAt);
}

/**
 * Set while this device syncs with an account, signed in or not: edits made
 * while signed out still have to be noted, so sync still has to load.
 */
export const SYNC_FLAG_KEY = "stacked:sync";

export function syncsHere(): boolean {
  try {
    return browserStorage()?.getItem(SYNC_FLAG_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * The same, for wording: where things are kept and what a delete reaches.
 * False while sample data is on screen, since that never syncs.
 */
export function useSyncsHere(): boolean {
  return useSyncExternalStore(subscribe, () => !isDemoMode() && syncsHere(), () => false);
}

export function markSyncsHere(syncs: boolean): void {
  try {
    if (syncs) browserStorage()?.setItem(SYNC_FLAG_KEY, "1");
    else browserStorage()?.removeItem(SYNC_FLAG_KEY);
  } catch {
    // Blocked storage: edits made while signed out are noted at the next sign-in.
  }
}
