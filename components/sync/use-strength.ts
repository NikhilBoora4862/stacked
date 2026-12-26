"use client";

import { useEffect, useState } from "react";
import type { StrengthCheck } from "@/lib/passphrase";

/** How long to wait before saying it hasn't come. If it comes later, it's used all the same. */
const TOO_LONG = 20_000;

/**
 * The strength check for a new passphrase. Its word lists are a big download,
 * so it starts when a form that needs it appears, and never before.
 */
export function useStrength() {
  const [loaded, setLoaded] = useState<{ isStrong: StrengthCheck } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => setFailed(true), TOO_LONG);
    import("@/lib/strength")
      .then(
        (strength) => current && setLoaded(strength),
        () => current && setFailed(true),
      )
      .finally(() => clearTimeout(timer));
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [attempt]);

  return {
    /** Null until it's here. */
    isStrong: loaded && loaded.isStrong,
    failed: failed && !loaded,
    retry() {
      setFailed(false);
      setAttempt((n) => n + 1);
    },
  };
}
