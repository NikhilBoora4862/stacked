import { browserStorage, type FlagStorage } from "./db";
import { formatDueDate } from "./format";
import type { ISODate } from "./types";

/*
 * When this browser last exported a backup, for "Last backup: Dec 3" on Your
 * data. Only the date is kept (YYYY-MM-DD), in localStorage beside the
 * theme. It's about this device's export, not the data, so importing or
 * exiting sample data leaves it alone.
 */

export const LAST_BACKUP_KEY = "stacked:last-backup";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The day of the last export, or null if never (or unreadable). */
export function readLastBackup(storage: FlagStorage | null = browserStorage()): ISODate | null {
  try {
    const value = storage?.getItem(LAST_BACKUP_KEY);
    return value && ISO_DATE.test(value) ? value : null;
  } catch {
    return null;
  }
}

/** Records an export made on `date`. Blocked storage is ignored. */
export function saveLastBackup(date: ISODate, storage: FlagStorage | null = browserStorage()): void {
  try {
    storage?.setItem(LAST_BACKUP_KEY, date);
  } catch {
    // Storage full or blocked: the backup still downloaded.
  }
}

/** "Last backup: never", "Last backup: today", "Last backup: Nov 20". */
export function lastBackupText(date: ISODate | null, today: ISODate): string {
  if (!date) return "Last backup: never";
  if (date === today) return "Last backup: today";
  return `Last backup: ${formatDueDate(date, today)}`;
}
