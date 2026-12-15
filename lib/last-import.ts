import { browserStorage, isDemoMode, type FlagStorage } from "./db";
import { daysBetweenISO, isISODate } from "./dates";
import type { ISODate } from "./types";

/*
 * When a statement was last imported on this device, for "Last import: 3
 * days ago" on the dashboard. Only the date is kept (YYYY-MM-DD), in
 * localStorage beside the theme. Sample data keeps its own, so trying the
 * sample statement never shows on your own dashboard, and leaving sample
 * data forgets it. Importing the same file again counts as an import even
 * though it adds nothing.
 */

export const LAST_IMPORT_KEY = "stacked:last-import";
export const DEMO_LAST_IMPORT_KEY = "stacked:demo-last-import";

function key(storage: FlagStorage | null): string {
  return isDemoMode(storage ?? undefined) ? DEMO_LAST_IMPORT_KEY : LAST_IMPORT_KEY;
}

/** The day of the last import, or null if never (or unreadable). */
export function readLastImport(storage: FlagStorage | null = browserStorage()): ISODate | null {
  try {
    const value = storage?.getItem(key(storage));
    return value && isISODate(value) ? value : null;
  } catch {
    return null;
  }
}

/** Records an import on `date`; null forgets it (Delete imported transactions). */
export function saveLastImport(date: ISODate | null, storage: FlagStorage | null = browserStorage()): void {
  try {
    if (date) storage?.setItem(key(storage), date);
    else storage?.removeItem(key(storage));
  } catch {
    // Storage full or blocked: the import itself is saved.
  }
}

/** Leaving sample data forgets the sample statement's import. */
export function forgetDemoImport(storage: FlagStorage | null = browserStorage()): void {
  try {
    storage?.removeItem(DEMO_LAST_IMPORT_KEY);
  } catch {
    // Nothing to forget.
  }
}

/** "Last import: today", "Last import: yesterday", "Last import: 12 days ago", "No statement imported yet". */
export function lastImportText(date: ISODate | null, today: ISODate): string {
  if (!date) return "No statement imported yet";
  const days = daysBetweenISO(date, today);
  if (days <= 0) return "Last import: today";
  if (days === 1) return "Last import: yesterday";
  return `Last import: ${days} days ago`;
}
