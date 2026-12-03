"use client";

import { CountBadge } from "@/components/count-badge";
import { useJustBecame } from "@/components/use-just-became";
import { useOverdueCount } from "./use-overdue-count";

/**
 * Red count beside "Plans" in the sidebar; it bumps when the count changes.
 * Nothing when nothing is overdue, except right after the last overdue
 * payment is dealt with: then a green 0, until the next page load.
 */
export function OverdueBadge() {
  const count = useOverdueCount();
  if (count === undefined) return null;
  return <LoadedBadge count={count} />;
}

function LoadedBadge({ count }: { count: number }) {
  const cleared = useJustBecame(count === 0);
  if (count === 0 && !cleared) return null;
  return (
    <>
      <CountBadge count={count} tone="alert" />
      <span className="sr-only">
        ,{" "}
        {count === 0
          ? "no overdue payments"
          : `${count} overdue ${count === 1 ? "payment" : "payments"}`}
      </span>
    </>
  );
}
