"use client";

import { useState } from "react";

/** The class that shakes a field once (see @keyframes shake). */
export const SHAKE_CLASS = "animate-[shake_var(--motion-base)_var(--motion-ease)]";

/**
 * A field that shakes once on a bad value: call `shake()`, and spread
 * `shakeProps` on the element that should move (a wrapper, so the input
 * keeps focus). Pair it with error text: the shake is never the only signal.
 * It never has to finish: typing (or any input inside the wrapper) stops it
 * where it is and the field settles back.
 */
export function useShake() {
  const [shaking, setShaking] = useState(false);
  return {
    shake: () => setShaking(true),
    shakeProps: {
      className: shaking ? SHAKE_CLASS : undefined,
      onAnimationEnd: () => setShaking(false),
      onInput: () => setShaking(false),
    },
  };
}
