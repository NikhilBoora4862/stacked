import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { StackedDB } from "@/lib/db";
import { eraseDevice, type KeyStorage } from "@/lib/erase";

function storage(entries: Record<string, string>): KeyStorage & { keys(): string[] } {
  const map = new Map(Object.entries(entries));
  return {
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (key) => void map.delete(key),
    keys: () => [...map.keys()],
  };
}

const opened: StackedDB[] = [];
async function database(name: string): Promise<StackedDB> {
  const db = new StackedDB(name);
  opened.push(db);
  // One row in every table there is, so a table added later is covered too.
  for (const table of db.tables) {
    const key = [table.schema.primKey.keyPath].flat() as string[];
    await table.put(Object.fromEntries(key.map((part) => [part, "x"])));
  }
  return db;
}
const rows = (db: StackedDB) => Promise.all(db.tables.map((table) => table.count()));

afterEach(async () => {
  for (const db of opened.splice(0)) await db.delete();
});

describe("erasing this device", () => {
  it("empties every table, and only in the database it's given", async () => {
    const real = await database("erase-real");
    const sample = await database("erase-sample");
    expect(real.tables.length).toBeGreaterThanOrEqual(11);
    expect(Math.min(...(await rows(real)))).toBe(1);
    await eraseDevice(real, []);
    expect(new Set(await rows(real))).toEqual(new Set([0]));
    expect(new Set(await rows(sample))).toEqual(new Set([1]));
  });

  it("forgets everything kept beside it but the theme, and nothing of another site's", async () => {
    const local = storage({
      "stacked:account": "a sign-in",
      "stacked:sync": "1",
      "stacked:last-backup": "2026-12-01",
      "stacked:theme": "dark",
      "something-else": "stays",
    });
    const session = storage({ "stacked:check": "a draft", "stacked:import-plan": "another" });
    await eraseDevice(await database("erase-keys"), [local, null, session]);
    expect(local.keys()).toEqual(["stacked:theme", "something-else"]);
    expect(session.keys()).toEqual([]);
  });

  it("touches nothing else if the database can't be emptied", async () => {
    const db = await database("erase-fails");
    db.close();
    const local = storage({ "stacked:last-backup": "2026-12-01" });
    await expect(eraseDevice(db, [local])).rejects.toThrow();
    expect(local.keys()).toEqual(["stacked:last-backup"]);
    await db.open();
    expect(Math.min(...(await rows(db)))).toBe(1);
  });
});
