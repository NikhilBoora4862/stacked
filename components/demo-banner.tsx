"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { isDemoMode } from "@/lib/db";
import { exitDemo } from "@/lib/demo-mode";

const subscribe = () => () => {};

/** Shown on every page while demo mode is on. */
export function DemoBanner() {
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
      aria-label="Demo mode"
      className="border-b border-amber-500/40 bg-amber-500/10"
    >
      <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3 px-4 py-2">
        <p className="text-sm">
          <span className="font-semibold">Demo mode</span>: sample data.
          Anything you add here is deleted when you exit.
        </p>
        <Button
          variant="outline"
          className="h-11 shrink-0 px-3"
          onClick={handleExit}
          disabled={exiting}
        >
          {exiting ? "Exiting…" : "Exit demo"}
        </Button>
      </div>
    </div>
  );
}
