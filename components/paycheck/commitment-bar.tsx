import type { CommitmentLevel } from "@/lib/paycheck";
import { cn } from "@/lib/utils";

const FILL: Record<CommitmentLevel, string> = {
  ok: "bg-primary",
  high: "bg-amber-500",
  over: "bg-destructive",
};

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
      className={cn("h-2 overflow-hidden rounded-full bg-muted", className)}
    >
      <div
        className={cn("h-full rounded-full", FILL[level])}
        style={{ width: `${Math.min(percent, 100)}%` }}
      />
    </div>
  );
}
