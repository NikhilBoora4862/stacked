"use client";

import { useEffect, useRef, useState } from "react";
import { countFromZero, countUpStart, interpolateCents } from "@/lib/count-up";
import { easeMotion, motionDuration, type MotionSpeed } from "@/lib/motion";
import { recallValue, rememberValue } from "./motion-memory";

/**
 * `value`, animated: when it changes, counts from the old amount to the new
 * one over --motion-slow (600ms; `speed` picks another token) on the shared
 * curve. Never on the first render of a key in this tab. Instant under
 * reduced motion.
 */
export function useCountUp(
  value: number,
  memoryKey?: string,
  speed: MotionSpeed = "slow",
): number {
  const [start] = useState(() =>
    countUpStart(recallValue(memoryKey), value),
  );
  const [display, setDisplay] = useState(start ?? value);
  const shown = useRef(start ?? value);

  useEffect(() => {
    rememberValue(memoryKey, value);
    const from = shown.current;
    if (from === value) return;
    const duration = motionDuration(speed);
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
  }, [value, memoryKey, speed]);

  return display;
}

/**
 * `value`, counted up from zero once, when `run` is true as the component
 * mounts (a chart opened by a user action); after that, and whenever `run`
 * is false, simply `value`. A change mid-count carries on toward the new
 * value. Instant under reduced motion.
 */
export function useCountUpOnce(value: number, run: boolean): number {
  const [progress, setProgress] = useState(run ? 0 : 1);
  useEffect(() => {
    if (!run) return;
    const duration = motionDuration("slow");
    const began = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = duration > 0 ? Math.min(1, (now - began) / duration) : 1;
      setProgress(t);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [run]);
  return countFromZero(value, progress, easeMotion);
}
