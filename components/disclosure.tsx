"use client";

import { ChevronDownIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A button that shows and hides what's under it. The content opens and
 * closes by row height (grid rows 0fr ↔ 1fr, never a measured height) and
 * the chevron turns 180°. aria-expanded (and `label`, which can say "Show"
 * or "Hide") carries the state; closed content is inert.
 */
export function Disclosure({
  label,
  children,
  className,
  buttonClassName,
}: {
  label: (open: boolean) => ReactNode;
  children: ReactNode;
  className?: string;
  buttonClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex min-h-11 w-full items-center justify-between gap-2 rounded-lg text-left text-sm font-semibold",
          buttonClassName,
        )}
      >
        {label(open)}
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-4 shrink-0 text-muted transition-[rotate] duration-(--motion-base) ease-motion",
            open && "rotate-180",
          )}
        />
      </button>
      <div
        id={id}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-(--motion-base) ease-motion",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="min-h-0 overflow-hidden">{children}</div>
      </div>
    </div>
  );
}
