"use client";

import { exitSampleData, useSampleData } from "@/components/use-sample-data";
import { cn } from "@/lib/utils";

/**
 * "You're viewing sample data." with a way out. Shown while demo mode is on:
 * at the foot of the sidebar on laptop and up, and as a slim note under the
 * top row on phones and tablets.
 */
export function SampleDataNote({ className }: { className?: string }) {
  const state = useSampleData();
  if (state === "off") return null;
  const exiting = state === "exiting";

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
        onClick={exitSampleData}
        disabled={exiting}
        className="relative after:absolute after:-inset-x-1 after:-inset-y-3.5 rounded-sm font-semibold text-ink underline underline-offset-2 hover:text-amber-text disabled:opacity-60"
      >
        {exiting ? "Exiting…" : "Exit sample data"}
      </button>
    </div>
  );
}
