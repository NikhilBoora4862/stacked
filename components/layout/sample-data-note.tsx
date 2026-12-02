"use client";

import { useState, useSyncExternalStore } from "react";
import { isDemoMode } from "@/lib/db";
import { exitDemo } from "@/lib/demo-mode";
import { cn } from "@/lib/utils";

const subscribe = () => () => {};

/**
 * "You're viewing sample data." with a way out. Shown while demo mode is on:
 * at the foot of the sidebar on laptop and up, and as a slim note under the
 * top row on phones and tablets.
 */
export function SampleDataNote({ className }: { className?: string }) {
  // false on the server and during hydration, then the real value.
  const demo = useSyncExternalStore(
    subscribe,
    () => isDemoMode(),
    () => false,
  );
  const [exiting, setExiting] = useState(false);
  if (!demo) return null;

  async function handleExit() {
    setExiting(true);
    try {
      await exitDemo();
    } finally {
      // A full reload (not router.push) is deliberate: it drops live queries
      // bound to the old database. See lib/db.ts getDb().
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    }
  }

  return (
    <div
      role="region"
      aria-label="Sample data"
      className={cn(
        "rounded-xl bg-surface-2 p-3 text-[13px] leading-[1.4] text-muted",
        className,
      )}
    >
      You&apos;re viewing sample data.{" "}
      <button
        type="button"
        onClick={handleExit}
        disabled={exiting}
        className="relative after:absolute after:-inset-x-1 after:-inset-y-3.5 rounded-sm font-semibold text-ink underline underline-offset-2 hover:text-amber-text disabled:opacity-60"
      >
        {exiting ? "Exiting…" : "Exit sample data"}
      </button>
    </div>
  );
}
