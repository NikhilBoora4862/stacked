"use client";

import { Fragment, type ReactNode } from "react";
import { usePresence } from "./use-presence";

/**
 * Renders `items`, keeping a removed one for a moment with leaving=true so
 * its row can collapse (put it in a Collapse with open={!leaving}) instead
 * of vanishing. The shared "removed row" motion.
 */
export function PresenceList<T>({
  items,
  keyOf,
  children,
}: {
  items: readonly T[];
  keyOf: (item: T) => string;
  children: (item: T, leaving: boolean, index: number) => ReactNode;
}) {
  const shown = usePresence(items, keyOf);
  return (
    <>
      {shown.map((e, i) => (
        <Fragment key={e.key}>{children(e.item, e.leaving, i)}</Fragment>
      ))}
    </>
  );
}
