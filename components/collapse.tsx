"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Shows or hides its content by collapsing a grid track (0fr ↔ 1fr, never a
 * measured size) while it fades: rows for height, columns for width. Space
 * the content takes from its neighbours (a margin or gap) belongs inside,
 * so it collapses too. Clipped only while closed, so focus outlines show
 * when open; inert while closed.
 */
export function Collapse({
  open,
  axis = "y",
  speed = "base",
  className,
  children,
}: {
  open: boolean;
  /** "y" collapses height, "x" width. */
  axis?: "x" | "y";
  speed?: "base" | "medium";
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      inert={!open}
      className={cn(
        "grid ease-motion",
        speed === "base" ? "duration-(--motion-base)" : "duration-(--motion-medium)",
        axis === "y"
          ? "transition-[grid-template-rows,opacity]"
          : "transition-[grid-template-columns,opacity]",
        axis === "y"
          ? open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          : open ? "grid-cols-[1fr]" : "grid-cols-[0fr]",
        open ? "opacity-100" : "opacity-0",
        className,
      )}
    >
      <div className={cn(axis === "y" ? "min-h-0" : "min-w-0", !open && "overflow-hidden")}>
        {children}
      </div>
    </div>
  );
}
