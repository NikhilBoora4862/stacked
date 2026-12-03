"use client";

import { useState, type ReactNode } from "react";
import { useMediaQuery } from "@/components/use-media-query";
import { magneticOffset } from "@/lib/magnetic";

/**
 * Leans its child toward the pointer, at most 6px, and eases back on
 * leave. Desktop fine pointers only, and never under reduced motion; it
 * moves by transform, so layout doesn't shift.
 */
export function Magnetic({ children }: { children: ReactNode }) {
  const enabled = useMediaQuery(
    "(pointer: fine) and (prefers-reduced-motion: no-preference)",
  );
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  if (!enabled) return <>{children}</>;
  return (
    <span
      className="inline-flex transition-[translate] duration-(--motion-fast) ease-motion"
      style={{ translate: `${offset.x}px ${offset.y}px` }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setOffset(
          magneticOffset(
            e.clientX - (r.left + r.width / 2),
            e.clientY - (r.top + r.height / 2),
            r.width / 2,
            r.height / 2,
          ),
        );
      }}
      onPointerLeave={() => setOffset({ x: 0, y: 0 })}
    >
      {children}
    </span>
  );
}
