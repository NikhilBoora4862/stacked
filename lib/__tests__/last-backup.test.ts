import { describe, expect, it } from "vitest";
import type { FlagStorage } from "@/lib/db";
import {
  LAST_BACKUP_KEY,
  lastBackupText,
  readLastBackup,
  saveLastBackup,
} from "@/lib/last-backup";

function memory(): FlagStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe("last backup", () => {
  it("is never until an export is saved, then that day", () => {
    const storage = memory();
    expect(readLastBackup(storage)).toBeNull();
    saveLastBackup("2026-11-20", storage);
    expect(storage.data.get(LAST_BACKUP_KEY)).toBe("2026-11-20");
    expect(readLastBackup(storage)).toBe("2026-11-20");
  });

  it("ignores a value that isn't a date, and blocked storage", () => {
    const storage = memory();
    storage.setItem(LAST_BACKUP_KEY, "yesterday");
    expect(readLastBackup(storage)).toBeNull();
    expect(readLastBackup(null)).toBeNull();
    const blocked: FlagStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {},
    };
    expect(readLastBackup(blocked)).toBeNull();
    expect(() => saveLastBackup("2026-12-03", blocked)).not.toThrow();
  });

  it("reads as never, today, or the date", () => {
    expect(lastBackupText(null, "2026-12-03")).toBe("Last backup: never");
    expect(lastBackupText("2026-12-03", "2026-12-03")).toBe("Last backup: today");
    expect(lastBackupText("2026-11-20", "2026-12-03")).toBe("Last backup: Nov 20");
    expect(lastBackupText("2025-11-20", "2026-12-03")).toBe("Last backup: Nov 20, 2025");
  });
});
