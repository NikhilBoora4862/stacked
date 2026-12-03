"use client";

import { buttonVariants } from "@/components/ui/button";
import { exitSampleData, useSampleData } from "@/components/use-sample-data";
import { cn } from "@/lib/utils";

/**
 * Laptop and up: "Sample data" with an Exit button, in the top bar beside
 * the month and Export data while demo mode is on. Neutral outline; amber
 * stays on Add plan.
 */
export function SampleDataPill() {
  const state = useSampleData();
  if (state === "off") return null;
  return (
    <div className="flex h-[38px] items-center gap-2.5 rounded-lg border border-line-2 bg-surface pr-1 pl-3 text-[13px] font-medium whitespace-nowrap text-muted">
      Sample data
      <button
        type="button"
        onClick={exitSampleData}
        disabled={state === "exiting"}
        className={cn(
          buttonVariants({ variant: "secondary", size: "sm" }),
          "h-7 rounded-md px-2.5",
        )}
      >
        Exit<span className="sr-only"> sample data</span>
      </button>
    </div>
  );
}
