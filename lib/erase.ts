import type { StackedDB } from "./db";
import { THEME_KEY } from "./theme";

/*
 * Erasing this device, for someone who is deleting their account and wants
 * nothing left here either. The sample data has its own database and isn't
 * anyone's, so it's left alone.
 */

/** Everything Stacked keeps beside the database: the last backup's date, drafts, a sign-in. */
const PREFIX = "stacked:";

export type KeyStorage = Pick<Storage, "length" | "key" | "removeItem">;

/** Empties the database first: if that fails, nothing else is touched. */
export async function eraseDevice(db: StackedDB, storages: (KeyStorage | null)[]): Promise<void> {
  await db.transaction("rw", db.tables, () => Promise.all(db.tables.map((table) => table.clear())));
  for (const storage of storages) {
    if (!storage) continue;
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    for (const key of keys) {
      // Light or dark is a setting, not something about anyone.
      if (key?.startsWith(PREFIX) && key !== THEME_KEY) storage.removeItem(key);
    }
  }
}
