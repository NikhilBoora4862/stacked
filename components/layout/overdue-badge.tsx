"use client";

import { useOverdueCount } from "./use-overdue-count";

/** Red count beside "Plans" in the sidebar. Nothing when nothing is overdue. */
export function OverdueBadge() {
  const count = useOverdueCount();
  if (!count) return null;
  return (
    <>
      <span
        aria-hidden
        className="grid h-5 min-w-5 place-items-center rounded-md bg-badge px-[5px] text-xs font-bold text-white"
      >
        {count}
      </span>
      <span className="sr-only">
        , {count} overdue {count === 1 ? "payment" : "payments"}
      </span>
    </>
  );
}
