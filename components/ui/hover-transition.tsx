import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * Hover Transition, ported from Componentry (MIT, componentry.dev/docs).
 *
 * The original swaps a whole card for another with one of eight effects,
 * plus a pointer-following tilt and a glare. This keeps one effect, the
 * wipe, for a single line of text: on hover, `hover` wipes in from the
 * left over `children`, on the surface colour so the line underneath is
 * covered. No tilt, no glare, no blur or scale. CSS only (.hover-wipe in
 * globals.css), so there's no JavaScript and nothing to get stuck.
 *
 * Desktop only: it runs inside @media (hover: hover) and (pointer: fine),
 * from a hovered `.hover-wipe-host` (or one with keyboard focus inside).
 * Phones never see the second line. Under reduced motion it appears at
 * once. `hover` is aria-hidden; say the same thing for screen readers in
 * `children` if it matters.
 */
export function HoverTransition({
  children,
  hover,
  className,
}: {
  children: ReactNode;
  hover: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-grid", className)}>
      <span className="[grid-area:1/1]">{children}</span>
      <span aria-hidden className="hover-wipe [grid-area:1/1] bg-surface">
        {hover}
      </span>
    </span>
  );
}
