import { browserStorage, isDemoMode, realDatabase, type FlagStorage } from "./db";

/**
 * Asking the browser to keep this site's storage (navigator.storage.persist),
 * so it isn't cleared under storage pressure. Asked once, silently, after
 * someone saves their first real plan; never for sample data, which is
 * meant to be thrown away.
 */

/** Set once the browser has been asked, so it's never asked again. */
export const PERSIST_ASKED_KEY = "stacked:persist-asked";

/** The part of navigator.storage this needs; missing where unsupported. */
export interface PersistableStorage {
  persist?: () => Promise<boolean>;
}

export interface PersistContext {
  /** Sample data is showing (the demo database is in use). */
  sampleData: boolean;
  /** Real plans saved, counting the one just saved. */
  planCount: number;
  /** navigator.storage, or undefined where there's none. */
  storage: PersistableStorage | undefined;
  /** Where "already asked" is remembered; null when storage is blocked. */
  flags: FlagStorage | null;
}

/**
 * Asks for persistent storage if this save was the first real plan and the
 * browser hasn't been asked before. Never throws. Returns whether it asked.
 */
export async function persistAfterFirstPlan({
  sampleData,
  planCount,
  storage,
  flags,
}: PersistContext): Promise<boolean> {
  if (sampleData || planCount !== 1) return false;
  if (typeof storage?.persist !== "function") return false;
  try {
    if (flags?.getItem(PERSIST_ASKED_KEY) === "1") return false;
    flags?.setItem(PERSIST_ASKED_KEY, "1");
  } catch {
    // Can't remember it; asking anyway is harmless.
  }
  try {
    await storage.persist();
  } catch {
    // Refused or failed: the data still saved, so say nothing.
  }
  return true;
}

/** persistAfterFirstPlan with the browser's own storage and database. */
export async function persistIfFirstPlan(): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || isDemoMode()) return false;
    return await persistAfterFirstPlan({
      sampleData: false,
      planCount: await realDatabase().plans.count(),
      storage: navigator.storage,
      flags: browserStorage(),
    });
  } catch {
    return false;
  }
}
