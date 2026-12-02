"use client";

import { useOverdueCount } from "./use-overdue-count";

/** The bell's red dot and its screen-reader count, when anything is overdue. */
export function BellStatus() {
  const count = useOverdueCount();
  if (!count) return null;
  return (
    <>
      <span className="sr-only">, {count} overdue</span>
      <span
        aria-hidden
        className="absolute top-2.5 right-[11px] size-2 rounded-full bg-badge"
      />
    </>
  );
}
