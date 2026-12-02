import type { CommitmentLevel } from "@/lib/paycheck";
import { cn } from "@/lib/utils";
import { COMMITMENT_FILL } from "./commitment-colors";

/** Decorative: the percentage is always printed next to it. */
export function CommitmentBar({
  percent,
  level,
  className,
}: {
  percent: number;
  level: CommitmentLevel;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn("h-2 overflow-hidden rounded-full bg-surface-2", className)}
    >
      <div
        className={cn("h-full rounded-full", COMMITMENT_FILL[level])}
        style={{ width: `${Math.min(percent, 100)}%` }}
      />
    </div>
  );
}
