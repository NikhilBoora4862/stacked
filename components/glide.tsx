import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/**
 * The sliding highlight shared by the sidebar, the bottom nav, the plan
 * tabs and segmented controls (.glide in globals.css). Each places it with
 * translate (or transform) for the chosen item; it glides there on the
 * shared curve when the choice changes and is simply in place on load.
 * Hidden (faded) when nothing is chosen, so it slides from the last item.
 */
export function Glide({
  visible = true,
  className,
  style,
}: {
  visible?: boolean;
  className?: string;
  style: CSSProperties;
}) {
  return (
    <span
      aria-hidden
      className={cn("glide absolute", !visible && "opacity-0", className)}
      style={style}
    />
  );
}
