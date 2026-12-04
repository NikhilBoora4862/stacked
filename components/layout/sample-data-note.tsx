"use client";

import { Collapse } from "@/components/collapse";
import { Button } from "@/components/ui/button";
import { exitSampleData, useSampleData } from "@/components/use-sample-data";

/**
 * Phones and tablets: "You're viewing sample data." under the top row, with
 * a full-width Exit sample data button. Laptop and up use the top bar's
 * SampleDataPill instead. Exiting collapses its height as it fades
 * (--motion-medium); `className` spaces it from the top row and collapses
 * with it.
 */
export function SampleDataNote({ className }: { className?: string }) {
  const state = useSampleData();
  if (state === "off") return null;
  return (
    <Collapse open={state === "on"} speed="medium">
      <div className={className}>
        <div
          role="region"
          aria-label="Sample data"
          // Concentric: the button's 12px corner plus the 12px padding.
          className="rounded-2xl bg-surface-2 p-3 text-[13px] leading-[1.4] text-muted"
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
      </div>
    </Collapse>
  );
}
