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
  open: controlled,
  onOpenChange,
}: {
  label: (open: boolean) => ReactNode;
  children: ReactNode;
  className?: string;
  buttonClassName?: string;
  /** Controlled open state (with onOpenChange); closed by default otherwise. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [own, setOwn] = useState(false);
  const open = controlled ?? own;
  const setOpen = (next: (o: boolean) => boolean) => {
    const value = next(open);
    setOwn(value);
    onOpenChange?.(value);
  };
  const id = useId();
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          // The row lights up under a pointer: 8px of bleed each side keeps
          // the text where it was.
          "-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center justify-between gap-2 rounded-lg px-2 text-left text-sm font-semibold hover:bg-surface-2",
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
