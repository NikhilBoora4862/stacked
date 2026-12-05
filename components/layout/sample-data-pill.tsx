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
        <div className={PILL}>
          Sample data
          <button
            type="button"
            onClick={exitSampleData}
            disabled={state === "exiting"}
            className={EXIT}
          >
            Exit<span className="sr-only"> sample data</span>
          </button>
        </div>
      </div>
    </Collapse>
  );
}

const PILL =
  "flex h-[38px] items-center gap-2.5 rounded-lg border border-line-2 bg-surface pr-1 pl-3 pointer-coarse:h-[46px] pointer-coarse:pr-0 text-[13px] font-medium whitespace-nowrap text-muted";
const EXIT = cn(
  buttonVariants({ variant: "secondary", size: "sm" }),
  "h-7 rounded-md px-2.5 pointer-coarse:rounded-[calc(var(--radius-lg)-1px)]",
);

/**
 * The pill's stand-in while the top bar loads: the same box, shown only
 * when <html data-sample> says sample data is on (lib/sample-flag.ts), so
 * the bar is already the right width. Not interactive, hidden from
 * screen readers.
 */
export function SampleDataPillPlaceholder() {
  return (
    <span aria-hidden className="sample-pill-placeholder hidden">
      <span className={PILL}>
        Sample data
        <span className={cn(EXIT, "min-w-0")}>Exit</span>
      </span>
    </span>
  );
}
