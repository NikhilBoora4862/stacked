"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/** A step's title. With `focus`, takes it: the form it replaced had it. */
export function StepTitle({ focus, children }: { focus: boolean; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) heading.current?.focus();
  }, [focus]);
  return (
    <h2 ref={heading} tabIndex={-1} className="text-[17px] font-bold outline-none">
      {children}
    </h2>
  );
}

/** A box to tick, with its words as part of the tap target. */
export function Tick({
  id,
  checked,
  onChange,
  hint,
  error,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={!!error}
          aria-describedby={cn(!!hint && `${id}-hint`, error && `${id}-error`) || undefined}
          className="size-5 shrink-0 cursor-pointer accent-amber-text"
        />
        {children}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-[13px] text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-[13px] font-medium text-red">
          {error}
        </p>
      )}
    </div>
  );
}

/** What went wrong with the button just pressed. */
export function Failed({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-sm font-medium text-red">
      {children}
    </p>
  );
}

/** A link-styled button, for the way round a form. */
export function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="link-draw-host inline-flex min-h-11 items-center text-sm font-semibold text-amber-text"
    >
      <span className="link-draw link-draw-rest">{children}</span>
    </button>
  );
}
