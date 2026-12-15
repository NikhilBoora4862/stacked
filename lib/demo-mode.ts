import {
  browserStorage,
  demoDatabase,
  setDemoFlag,
  type FlagStorage,
  type StackedDB,
} from "./db";
import { forgetDemoImport } from "./last-import";
import { replaceAllData } from "./repo";

/*
 * Entering and leaving demo mode. Only ever touches the demo database; the
 * real one isn't opened. Callers reload the page afterwards so every live
 * query reconnects to the right database.
 */

export async function enterDemo(
  today: string,
  db: StackedDB = demoDatabase(),
  storage: FlagStorage | null = browserStorage(),
) {
  // The sample data is only needed here, so it loads with this call rather
  // than with every page that can exit sample mode.
  const { buildDemoData } = await import("./demo");
  await replaceAllData(buildDemoData(today), db);
  setDemoFlag(true, storage);
}

export async function exitDemo(
  db: StackedDB = demoDatabase(),
  storage: FlagStorage | null = browserStorage(),
) {
  // Flag first: even if the delete fails, the app goes back to real data.
  setDemoFlag(false, storage);
  forgetDemoImport(storage);
  await db.delete();
}
