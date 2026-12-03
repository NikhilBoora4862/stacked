"use client";

import { useEffect, useState } from "react";
import { motionDuration } from "@/lib/motion";
import { dropLeaving, mergePresence, type Present } from "@/lib/presence";

/**
 * `items`, plus any that have just been removed, marked leaving, for
 * --motion-medium so they can collapse (with Collapse) instead of
 * vanishing. With reduced motion they go at once.
 */
export function usePresence<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
): Present<T>[] {
  const [state, setState] = useState(() => ({
    items,
    shown: mergePresence<T>([], items, keyOf),
  }));
  let shown = state.shown;
  // Adjusting state during render when the data changes.
  if (state.items !== items) {
    shown = mergePresence(state.shown, items, keyOf);
    if (motionDuration("medium") === 0) shown = dropLeaving(shown);
    setState({ items, shown });
  }

  const anyLeaving = shown.some((e) => e.leaving);
  useEffect(() => {
    if (!anyLeaving) return;
    const timer = setTimeout(
      () => setState((s) => ({ ...s, shown: dropLeaving(s.shown) })),
      motionDuration("medium"),
    );
    return () => clearTimeout(timer);
  }, [anyLeaving, state.shown]);

  return shown;
}
