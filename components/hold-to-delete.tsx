"use client";

import { Trash2Icon } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { cn } from "@/lib/utils";

/** How long to hold before it deletes. */
export const HOLD_TO_DELETE_MS = 1000;

/**
 * Press and hold for a full second to delete: a red bar fills while held,
 * and letting go early drains it back. The label says what's happening
 * ("Keep holding…"), so the bar isn't the only signal. Enter or Space (and
 * a screen reader's activation) open the confirm step instead.
 */
export function HoldToDelete({
  label,
  onHeld,
  onConfirmRequest,
  className,
}: {
  label: string;
  onHeld: () => void;
  onConfirmRequest: () => void;
  className?: string;
}) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | null>(null);

  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  useEffect(() => stop, []);

  function start(e: React.PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    setHolding(true);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setHolding(false);
      onHeld();
    }, HOLD_TO_DELETE_MS);
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    onConfirmRequest();
  }

  // detail 0: a click with no pointer (assistive tech, or a synthetic one).
  function onClick(e: MouseEvent<HTMLButtonElement>) {
    if (e.detail === 0) onConfirmRequest();
  }

  return (
    <button
      type="button"
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={onKeyDown}
      onClick={onClick}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={`${label}: hold for one second, or press Enter to confirm`}
      className={cn(
        "press relative isolate inline-flex h-11 touch-manipulation items-center justify-center gap-1.5 overflow-hidden rounded-lg px-3 text-[13px] font-medium text-red select-none hover:bg-red-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red lg:h-8",
        className,
      )}
    >
      {/* Fills (linearly: it shows time held) and drains on the curve. */}
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 -z-10 origin-left bg-red/20",
          holding ? "scale-x-100 ease-linear" : "scale-x-0 duration-(--motion-base) ease-motion",
        )}
        style={{
          transitionProperty: "scale",
          transitionDuration: holding ? `${HOLD_TO_DELETE_MS}ms` : undefined,
        }}
      />
      <Trash2Icon aria-hidden strokeWidth={1.8} className="size-3.5" />
      <span aria-live="polite">{holding ? "Keep holding…" : `Hold to ${label.toLowerCase()}`}</span>
    </button>
  );
}
