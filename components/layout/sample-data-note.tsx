"use client";

import { Button } from "@/components/ui/button";
import { exitSampleData, useSampleData } from "@/components/use-sample-data";
import { cn } from "@/lib/utils";

/**
 * Phones and tablets: "You're viewing sample data." under the top row, with
 * a full-width Exit sample data button. Laptop and up use the top bar's
 * SampleDataPill instead.
 */
export function SampleDataNote({ className }: { className?: string }) {
  const state = useSampleData();
  if (state === "off") return null;
  return (
    <div
      role="region"
      aria-label="Sample data"
      className={cn(
        "rounded-xl bg-surface-2 p-3 text-[13px] leading-[1.4] text-muted",
        className,
      )}
    >
      <p>You&apos;re viewing sample data.</p>
      <Button
        variant="outline"
        size="lg"
        className="mt-2.5 w-full"
        onClick={exitSampleData}
        disabled={state === "exiting"}
      >
        Exit sample data
      </Button>
    </div>
  );
}
