"use client";

import { useCallback, useState } from "react";
import { motionDuration } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { DrawCheck } from "./draw-check";

export type SavePhase = "idle" | "saving" | "saved";

/**
 * A form's save: `phase` drives the bar and the button. Call `begin()` when
 * the save starts and `saved()` once it's written; `saved()` resolves after
 * a short "Saved" moment (none under reduced motion), so navigate after it.
 * `reset()` if nothing was saved (an error, or a confirm step).
 */
export function useSaveProgress() {
  const [phase, setPhase] = useState<SavePhase>("idle");
  const saved = useCallback(async () => {
    setPhase("saved");
    const ms = motionDuration("slow");
    if (ms > 0) await new Promise((r) => window.setTimeout(r, ms));
  }, []);
  return {
    phase,
    begin: () => setPhase("saving"),
    saved,
    reset: () => setPhase("idle"),
  };
}

/**
 * A thin amber bar that fills while saving and completes when saved, with
 * "Saved" announced to screen readers.
 */
export function SaveProgressBar({ phase, className }: { phase: SavePhase; className?: string }) {
  return (
    <>
      <div aria-hidden className={cn("h-0.5 overflow-hidden rounded-full", className)}>
        <span
          className={cn(
            "block h-full origin-left bg-amber transition-[scale,opacity] ease-motion",
            phase === "idle" && "scale-x-0 opacity-0 duration-0",
            phase === "saving" && "scale-x-[.7] opacity-100 duration-(--motion-slow)",
            phase === "saved" && "scale-x-100 opacity-100 duration-(--motion-fast)",
          )}
        />
      </div>
      <p className="sr-only" aria-live="polite">
        {phase === "saved" ? "Saved" : ""}
      </p>
    </>
  );
}

/** The submit button's words: the label, "Saving…", or a drawn check and "Saved". */
export function SaveLabel({ phase, label }: { phase: SavePhase; label: string }) {
  if (phase === "saving") return <>Saving…</>;
  if (phase === "saved") {
    return (
      <>
        <DrawCheck /> Saved
      </>
    );
  }
  return <>{label}</>;
}
