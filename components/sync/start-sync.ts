"use client";

import Dexie from "dexie";
import { accountClient, currentAccount, onAccountChange } from "@/components/account/use-account";
import { isDemoMode, realDatabase } from "@/lib/db";
import { SyncProblem } from "@/lib/sync-engine";
import { syncedTables } from "@/lib/sync-records";
import { type AccountRemote, connect } from "@/lib/sync-remote";
import { SyncRunner } from "@/lib/sync-runner";
import { ACCOUNTS_ON } from "@/lib/supabase";
import { markSyncsHere, setSyncStatus } from "./sync-store";

/*
 * The browser's side of sync (lib/sync-runner.ts): what counts as an edit,
 * as coming back to the page, and as being back online. It's the only thing
 * that loads the encryption and the sync code, and it's only loaded itself
 * on a device with an account (sync-agent.tsx, sync-card.tsx).
 */

let runner: SyncRunner | undefined;

/** For a page that opens on a device with an account. */
export function startSyncing(): void {
  if (ACCOUNTS_ON) syncRunner();
}

/** The one runner, started the first time anything asks for it. */
export function syncRunner(): SyncRunner {
  return (runner ??= start());
}

export async function accountRemote(userId: string): Promise<AccountRemote> {
  try {
    return connect(await accountClient(), userId);
  } catch {
    // The library couldn't be downloaded: no connection.
    throw new SyncProblem("offline");
  }
}

function start(): SyncRunner {
  const db = realDatabase();
  const runner = new SyncRunner({
    db,
    userId: () => currentAccount()?.id ?? null,
    connect: accountRemote,
    paused: isDemoMode,
    visible: () => document.visibilityState === "visible",
    // Tabs take turns. Without locks (an old browser) they may overlap,
    // which costs a repeated request and nothing else.
    alone: async (work) => {
      await (navigator.locks ? navigator.locks.request("stacked-sync", work) : work());
    },
    publish: setSyncStatus,
    mark: markSyncsHere,
  });

  // Dexie says which tables each write touched, in this tab or another.
  const inDatabase = (table: string) => `idb://${db.name}/${table}/`;
  const edits = syncedTables(db).map((table) => inDatabase(table.name));
  Dexie.on("storagemutated", (parts) => {
    const touched = (tables: string[]) =>
      Object.keys(parts).some((part) => part === "all" || tables.some((t) => part.startsWith(t)));
    if (touched(edits)) runner.edited();
    if (touched([inDatabase("syncState")])) runner.stateChanged();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") runner.woke();
    else void runner.leaving();
  });
  window.addEventListener("focus", () => runner.woke());
  window.addEventListener("online", () => void runner.syncNow());

  const open = () =>
    runner
      .load()
      .then(() => runner.syncNow())
      // Storage is blocked: nothing to sync, and nothing to sync with.
      .catch(() => setSyncStatus({ phase: "off", problem: null }));
  onAccountChange(() => void open());
  void open();
  return runner;
}
