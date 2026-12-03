import type { ComponentProps } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * A small button inside a list row: a 44px phone tap target that looks like
 * the 32px small button. The button's box is 44px tall and pulled back by
 * 6px above and below (negative margins), so the row is no taller; the
 * visible outline, hover fill and focus outline are on the inner box; the
 * shared press shrinks the whole button.
 */
export function RowButton({
  variant = "outline",
  icon = false,
  className,
  children,
  ...props
}: ComponentProps<"button"> & {
  variant?: "outline" | "ghost";
  /** A square 32px icon button (44px to the touch). */
  icon?: boolean;
}) {
  return (
    <button
      type="button"
      className={cn(
        "group/row press relative -my-1.5 flex h-11 min-w-11 shrink-0 items-center justify-center outline-none",
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          buttonVariants({ variant, size: icon ? "icon-sm" : "sm" }),
          "pointer-events-none group-hover/row:bg-surface-2 group-focus-visible/row:outline-2 group-focus-visible/row:outline-offset-2 group-focus-visible/row:outline-amber-text",
          variant === "outline" && "bg-transparent font-semibold",
          icon && "rounded-[9px] text-muted",
        )}
      >
        {children}
      </span>
    </button>
  );
}
