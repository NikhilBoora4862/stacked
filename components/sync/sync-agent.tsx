"use client";

import { useEffect } from "react";
import { whenIdle } from "@/components/lazy";
import { browserStorage } from "@/lib/db";
import { SESSION_KEY } from "@/lib/session-key";
import { syncsHere } from "./sync-store";

const signedInHere = () => !!browserStorage()?.getItem(SESSION_KEY);

/**
 * In the layout, so an edit on any page syncs. Without an account this one
 * look at localStorage is all there is: nothing about accounts, encryption
 * or sync is downloaded.
 */
export function SyncAgent() {
  useEffect(() => {
    let cancel: (() => void) | undefined;
    const start = () => {
      if (cancel || !(signedInHere() || syncsHere())) return;
      cancel = whenIdle(() => {
        import("./start-sync").then((m) => m.startSyncing()).catch(() => {});
      });
    };
    start();
    // Signed in from another tab. (On this one, the Account page starts it.)
    window.addEventListener("storage", start);
    return () => {
      window.removeEventListener("storage", start);
      cancel?.();
    };
  }, []);
  return null;
}
