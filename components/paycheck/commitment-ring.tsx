import type { CommitmentLevel } from "@/lib/paycheck";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { COMMITMENT_STROKE } from "./commitment-colors";

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Ring showing how much of a paycheck is committed. The arc is decorative;
 * the percentage is printed in the middle as text.
 */
export function CommitmentRing({
  percent,
  level,
  className,
}: {
  percent: number;
  level: CommitmentLevel;
  className?: string;
}) {
  const filled = Math.min(percent, 100) / 100;

  return (
    <div className={cn("relative size-28 shrink-0", className)}>
      <svg
        viewBox="0 0 120 120"
        aria-hidden
        focusable="false"
        className="size-full -rotate-90"
      >
        <circle
          cx="60"
          cy="60"
          r={RADIUS}
          fill="none"
          strokeWidth="10"
          className="stroke-muted"
        />
        {filled > 0 && (
          <circle
            cx="60"
            cy="60"
            r={RADIUS}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - filled)}
            className={COMMITMENT_STROKE[level]}
          />
        )}
      </svg>
      <p className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-4xl leading-none tabular-nums">
          {formatPercent(percent)}
        </span>
        <span className="mt-1 text-xs text-muted-foreground">committed</span>
      </p>
    </div>
  );
}
