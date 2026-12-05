"use client";

import { useId, useState, type CSSProperties } from "react";
import { arrivedByNavigation } from "@/components/route-memory";
import { cn } from "@/lib/utils";
import { SIGNATURE_PATHS, SIGNATURE_VIEWBOX } from "./signature-paths";

/*
 * Signature, ported from Componentry (MIT, componentry.dev/docs).
 *
 * The original loads a font at runtime (from its own site) with
 * opentype.js and animates with Framer Motion. Here the letters are
 * pre-built outlines (signature-paths.ts), and the drawing is CSS: a mask
 * of thick strokes traces each letter in turn (the shared `draw` keyframes,
 * --motion-slower a letter, --motion-stagger apart), uncovering the ink
 * underneath. No font request, no new dependency.
 *
 * It draws once, when About is opened from another page, and never again
 * while it's showing; on a load or refresh it's simply there. Under reduced
 * motion it's there at once. Decorative: the name is written in text
 * beside it.
 */
export function Signature({ className }: { className?: string }) {
  const [draw] = useState(() => arrivedByNavigation("/about"));
  const maskId = `signature-${useId().replace(/:/g, "")}`;
  // The mask covers the whole drawing (its default box is cut from the
  // viewport's origin, which here isn't 0,0), plus room for the stroke.
  const [x, y, w, h] = SIGNATURE_VIEWBOX.split(" ").map(Number);
  return (
    <svg
      aria-hidden
      viewBox={SIGNATURE_VIEWBOX}
      className={cn("h-auto overflow-visible", className)}
    >
      {draw && (
        <defs>
          <mask
            id={maskId}
            maskUnits="userSpaceOnUse"
            x={x - 10}
            y={y - 10}
            width={w + 20}
            height={h + 20}
          >
            {SIGNATURE_PATHS.map((d, i) => (
              <path
                key={i}
                d={d}
                pathLength={1}
                fill="none"
                stroke="white"
                strokeWidth={10}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="signature-stroke"
                style={{ "--i": i } as CSSProperties}
              />
            ))}
          </mask>
        </defs>
      )}
      <g fill="currentColor" mask={draw ? `url(#${maskId})` : undefined}>
        {SIGNATURE_PATHS.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
    </svg>
  );
}
