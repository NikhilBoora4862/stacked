"use client";

import { useSyncExternalStore } from "react";
import { type Account, readAccount } from "@/lib/auth";
import { browserStorage } from "@/lib/db";
import { SESSION_KEY } from "@/lib/session-key";
import { supabase } from "@/lib/supabase";

/*
 * Who is signed in on this device, for any component. The session the auth
 * library keeps in localStorage is the one source, read directly: there's no
 * loading state, it works offline, and pages without an account don't load
 * the library to find out.
 */

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

let lastRaw: string | null = null;
let lastAccount: Account | null = null;

/** The account in storage now. The same object until the session changes hands. */
export function currentAccount(): Account | null {
  const raw = browserStorage()?.getItem(SESSION_KEY) ?? null;
  if (raw !== lastRaw) {
    lastRaw = raw;
    const next = readAccount(raw);
    // A refreshed token rewrites the session: still the same person.
    if (next?.id !== lastAccount?.id || next?.email !== lastAccount?.email) {
      lastAccount = next;
    }
  }
  return lastAccount;
}

/** Calls back whenever who's signed in may have changed, in any tab. */
export function onAccountChange(listener: () => void): () => void {
  listeners.add(listener);
  // Signed in or out in another tab.
  const onStorage = (e: StorageEvent) => {
    if (e.key === SESSION_KEY || e.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** null when signed out, on the server and during hydration. */
export function useAccount(): Account | null {
  return useSyncExternalStore(onAccountChange, currentAccount, () => null);
}

/** Signs out here whatever the server says: the account it was for is gone. */
export function forgetSession(): void {
  browserStorage()?.removeItem(SESSION_KEY);
  notify();
}

let watching = false;

/** The client, with every sign-in and sign-out passed on to useAccount. */
export async function accountClient() {
  const client = await supabase();
  if (!watching) {
    watching = true;
    client.auth.onAuthStateChange(notify);
  }
  return client;
}
