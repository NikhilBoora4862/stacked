"use client";

import { Collapse } from "@/components/collapse";
import { buttonVariants } from "@/components/ui/button";
import { exitSampleData, useSampleData } from "@/components/use-sample-data";
import { cn } from "@/lib/utils";

/**
 * Laptop and up: "Sample data" with an Exit button, in the top bar beside
 * the month and Export data while demo mode is on. Neutral outline; amber
 * stays on Add plan. Exiting collapses its width as it fades
 * (--motion-medium), so the month slides over into its space.
 */
export function SampleDataPill() {
  const state = useSampleData();
  if (state === "off") return null;
  // -ml-2 cancels the toolbar's gap and the pl-2 inside puts it back, so
  // the gap collapses with the pill.
  return (
    <Collapse open={state === "on"} axis="x" speed="medium" className="-ml-2">
      <div className="pl-2">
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
      </div>
    </Collapse>
  );
}
