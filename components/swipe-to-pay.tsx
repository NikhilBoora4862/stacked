"use client";

import { CheckIcon } from "lucide-react";
import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { motionDuration } from "@/lib/motion";
import {
  swipeAxis,
  swipeOffset,
  swipeOutcome,
  swipeProgress,
} from "@/lib/swipe";
import { cn } from "@/lib/utils";
import { useMediaQuery } from "./use-media-query";

type Drag =
  | { phase: "idle" }
  | { phase: "pending" | "dragging"; x: number; y: number; id: number };

/**
 * Phones (under 768px): drag the row right past 40% of its width to mark
 * the payment paid, over a green layer; let go short of that and it springs
 * back. Vertical drags scroll the page as usual (touch-action: pan-y), and
 * taps still reach the buttons inside. The Mark paid button stays for
 * everyone else, and for keyboard and screen reader users.
 */
export function SwipeToPay({
  enabled,
  onPaid,
  className,
  children,
}: {
  /** False for paid payments: nothing to swipe. */
  enabled: boolean;
  onPaid: () => void;
  className?: string;
  children: ReactNode;
}) {
  const phone = useMediaQuery("(max-width: 47.98rem)");
  const active = enabled && phone;
  const rowRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag>({ phase: "idle" });
  const dragged = useRef(false);
  const [offset, setOffset] = useState(0);
  const [settling, setSettling] = useState(false);
  // Measured when a drag starts, for the check's progress while dragging.
  const [rowWidth, setRowWidth] = useState(0);
  const width = () => rowRef.current?.clientWidth ?? 0;

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!active || e.button !== 0) return;
    drag.current = { phase: "pending", x: e.clientX, y: e.clientY, id: e.pointerId };
    dragged.current = false;
    setSettling(false);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (d.phase === "idle" || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x;
    if (d.phase === "pending") {
      const axis = swipeAxis(dx, e.clientY - d.y);
      if (axis === "y") drag.current = { phase: "idle" };
      if (axis !== "x") return;
      drag.current = { ...d, phase: "dragging" };
      dragged.current = true;
      setRowWidth(width());
      // Keep getting moves if the finger leaves the row. (Throws if the
      // pointer is already gone; the drag still works without it.)
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
    }
    setOffset(swipeOffset(dx, width()));
  }

  function onPointerEnd(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    drag.current = { phase: "idle" };
    if (d.phase !== "dragging" || e.pointerId !== d.id) return;
    setSettling(true);
    if (e.type === "pointerup" && swipeOutcome(offset, width()) === "commit") {
      // Slide the rest of the way, then mark it paid and put the row back.
      setOffset(width());
      window.setTimeout(() => {
        onPaid();
        setOffset(0);
      }, motionDuration("fast"));
    } else {
      setOffset(0);
    }
  }

  const progress = swipeProgress(offset, rowWidth);

  return (
    <div ref={rowRef} className={cn("relative overflow-hidden", className)}>
      {active && (
        <div
          aria-hidden
          className="absolute inset-0 flex items-center gap-2 bg-paid px-5 text-sm font-bold text-on-paid"
          style={{ opacity: offset > 0 ? 1 : 0 }}
        >
          <CheckIcon
            className="size-5"
            strokeWidth={2.6}
            style={{ transform: `scale(${0.6 + 0.4 * progress})`, opacity: 0.4 + 0.6 * progress }}
          />
          Mark paid
        </div>
      )}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        // A swipe isn't a tap: don't let it press the button it started on.
        onClickCapture={(e) => {
          if (dragged.current) {
            e.preventDefault();
            e.stopPropagation();
            dragged.current = false;
          }
        }}
        className={cn(
          "relative bg-surface",
          active && "touch-pan-y",
          settling && "transition-transform duration-(--motion-base) ease-motion",
        )}
        style={offset ? { transform: `translateX(${offset}px)` } : undefined}
      >
        {children}
      </div>
    </div>
  );
}
