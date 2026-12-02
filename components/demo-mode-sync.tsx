"use client";

import { useEffect } from "react";
import { DEMO_FLAG_KEY } from "@/lib/db";

/**
 * Keeps every open tab on the same database. Turning sample data on or off
 * in one tab changes the flag in localStorage; other tabs get a `storage`
 * event and reload, so they never show (or write to) the database the flag
 * no longer names. See lib/db.ts getDb().
 */
export function DemoModeSync() {
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      // key is null when storage is cleared.
      if (e.key === DEMO_FLAG_KEY || e.key === null) window.location.reload();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return null;
}
