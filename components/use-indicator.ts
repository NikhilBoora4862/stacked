"use client";

import { useLayoutEffect, useRef, useState } from "react";

export interface IndicatorBox {
  left: number;
  width: number;
}

/**
 * Where a sliding indicator (an underline, a segmented control's highlight)
 * sits: the left edge and width of the `index`-th `[data-indicator-item]`
 * inside the returned ref's element. Measured before paint and again on
 * resize, so it's in place on first load and only slides on a change.
 */
export function useIndicator<T extends HTMLElement>(index: number) {
  const ref = useRef<T>(null);
  const [box, setBox] = useState<IndicatorBox | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const item = el.querySelectorAll<HTMLElement>("[data-indicator-item]")[index];
      setBox(item ? { left: item.offsetLeft, width: item.offsetWidth } : null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [index]);
  return { ref, box };
}
