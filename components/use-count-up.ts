"use client";

import { useEffect, useRef, useState } from "react";
import { countUpStart, interpolateCents } from "@/lib/count-up";
import { easeMotion, motionDuration } from "@/lib/motion";
import { recallValue, rememberValue } from "./motion-memory";

/**
 * `value`, animated: when it changes, counts from the old amount to the new
 * one over --motion-slow (600ms) on the shared curve. Never on the first
 * render of a key in this tab. Instant under reduced motion.
 */
export function useCountUp(value: number, memoryKey?: string): number {
  const [start] = useState(() =>
    countUpStart(recallValue(memoryKey), value),
  );
  const [display, setDisplay] = useState(start ?? value);
  const shown = useRef(start ?? value);

  useEffect(() => {
    rememberValue(memoryKey, value);
    const from = shown.current;
    if (from === value) return;
    const duration = motionDuration("slow");
    const began = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = duration > 0 ? Math.min(1, (now - began) / duration) : 1;
      const next = interpolateCents(from, value, easeMotion(t));
      shown.current = next;
      setDisplay(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, memoryKey]);

  return display;
}
