import type { ReactNode } from "react";

/**
 * An icon button's tooltip: its name, shown after a short wait on hover or
 * keyboard focus (fades in, rising 4px; see .tip in globals.css). Put it
 * inside a `tip-host` button or link that has the same text as its
 * aria-label; the tooltip itself is hidden from screen readers.
 */
export function Tip({
  children,
  side = "bottom",
  align = "center",
}: {
  children: ReactNode;
  side?: "bottom" | "top" | "left";
  /** Along the button's edge (ignored for side="left"). */
  align?: "start" | "center" | "end";
}) {
  return (
    <span
      aria-hidden
      className="tip"
      data-side={side}
      data-align={side === "left" ? undefined : align}
    >
      {children}
    </span>
  );
}
