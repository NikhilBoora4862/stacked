import { describe, expect, it } from "vitest";
import { DEMO_FLAG_KEY, type FlagStorage } from "@/lib/db";
import {
  DEMO_LAST_IMPORT_KEY,
  forgetDemoImport,
  LAST_IMPORT_KEY,
  lastImportText,
  readLastImport,
  saveLastImport,
} from "@/lib/last-import";

function memory(): FlagStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe("last import", () => {
  it("saves, reads and forgets the date", () => {
    const s = memory();
    expect(readLastImport(s)).toBeNull();
    saveLastImport("2026-12-10", s);
    expect(readLastImport(s)).toBe("2026-12-10");
    expect(s.data.get(LAST_IMPORT_KEY)).toBe("2026-12-10");
    saveLastImport(null, s);
    expect(readLastImport(s)).toBeNull();
  });

  it("ignores anything that isn't a date, and storage that throws", () => {
    const s = memory();
    s.data.set(LAST_IMPORT_KEY, "yesterday");
    expect(readLastImport(s)).toBeNull();
    const broken: FlagStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readLastImport(broken)).toBeNull();
    expect(() => saveLastImport("2026-12-10", broken)).not.toThrow();
    expect(readLastImport(null)).toBeNull();
  });

  it("sample data keeps its own, and leaving it forgets it", () => {
    const s = memory();
    saveLastImport("2026-12-01", s);
    s.setItem(DEMO_FLAG_KEY, "1");
    expect(readLastImport(s)).toBeNull();
    saveLastImport("2026-12-14", s);
    expect(s.data.get(DEMO_LAST_IMPORT_KEY)).toBe("2026-12-14");
    s.removeItem(DEMO_FLAG_KEY);
    forgetDemoImport(s);
    expect(readLastImport(s)).toBe("2026-12-01");
    expect(s.data.has(DEMO_LAST_IMPORT_KEY)).toBe(false);
  });

  it("says how long ago", () => {
    expect(lastImportText(null, "2026-12-15")).toBe("No statement imported yet");
    expect(lastImportText("2026-12-15", "2026-12-15")).toBe("Last import: today");
    expect(lastImportText("2026-12-14", "2026-12-15")).toBe("Last import: yesterday");
    expect(lastImportText("2026-11-15", "2026-12-15")).toBe("Last import: 30 days ago");
  });
});
