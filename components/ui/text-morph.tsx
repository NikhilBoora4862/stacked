"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * Text Morph, ported from Componentry (MIT, componentry.dev/docs).
 *
 * The original cycles a list of words on a timer, blurring through an SVG
 * alpha-threshold filter. Here it only moves when the value it shows
 * changes: the old text blurs out (4px) and fades as the new one comes into
 * focus in the same place, over --motion-base on the shared curve. No
 * timer, no loop, no threshold filter (it roughened small text). Both
 * layers share one grid cell, so the box is the wider of the two while it
 * runs and the layout never jumps. Under reduced motion the old layer isn't
 * drawn at all and the new one is simply there.
 *
 * Decorative: render it aria-hidden next to the plain value.
 */
export function TextMorph({
  previous,
  version,
  children,
  className,
  "aria-hidden": ariaHidden,
}: {
  "aria-hidden"?: boolean;
  /** What was shown before the change; undefined on first render. */
  previous: ReactNode | undefined;
  /** Changes with every change of value, restarting the morph. */
  version: number;
  children: ReactNode;
  className?: string;
}) {
  // The morph that has finished: its old layer is gone.
  const [settled, setSettled] = useState(-1);
  const morphing = previous !== undefined && settled !== version;
  return (
    <span aria-hidden={ariaHidden} className={cn("inline-grid", className)}>
      {morphing && (
        <span
          key={`out-${version}`}
          className="morph-out [grid-area:1/1] motion-reduce:hidden"
          onAnimationEnd={() => setSettled(version)}
        >
          {previous}
        </span>
      )}
      <span
        key={`in-${version}`}
        className={cn("[grid-area:1/1]", morphing && "morph-in")}
      >
        {children}
      </span>
    </span>
  );
}

/**
 * A short piece of text ("$811.52 left") that morphs when it changes.
 * Screen readers get the plain text.
 */
export function MorphingText({ text, className }: { text: string; className?: string }) {
  const [state, setState] = useState({ text, previous: undefined as string | undefined, version: 0 });
  // Adjusting state during render when the text changes (no effect needed).
  if (state.text !== text) {
    setState({ text, previous: state.text, version: state.version + 1 });
  }
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <TextMorph aria-hidden previous={state.previous} version={state.version}>
        {text}
      </TextMorph>
    </span>
  );
}
