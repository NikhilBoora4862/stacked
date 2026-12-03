import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/**
 * A check mark that draws itself on, stroke first to last, over
 * --motion-base. `animate={false}` shows it already drawn. Under reduced
 * motion it appears drawn (the animation jumps to its end).
 */
export function DrawCheck({
  animate = true,
  delay,
  strokeWidth = 2.4,
  className,
}: {
  animate?: boolean;
  /** A CSS time to wait first, e.g. "var(--motion-slow)". */
  delay?: string;
  strokeWidth?: number;
  className?: string;
}) {
  const style: CSSProperties | undefined = animate
    ? {
        strokeDasharray: 1,
        animation: `draw var(--motion-base) var(--motion-ease) ${delay ?? "0s"} both`,
      }
    : undefined;
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-4 shrink-0", className)}
    >
      <path d="M20 6 9 17l-5-5" pathLength={1} style={style} />
    </svg>
  );
}

/**
 * The paid-off mark: a ring draws around, then a check draws inside it.
 * Only when `animate`; otherwise it's simply there.
 */
export function PaidOffMark({
  animate,
  className,
}: {
  animate: boolean;
  className?: string;
}) {
  return (
    <span className={cn("relative grid size-12 place-items-center text-paid", className)}>
      <svg aria-hidden viewBox="0 0 48 48" fill="none" className="absolute inset-0 -rotate-90">
        <circle
          cx="24"
          cy="24"
          r="21"
          stroke="currentColor"
          strokeWidth="2.5"
          pathLength={1}
          style={
            animate
              ? {
                  strokeDasharray: 1,
                  animation: "draw var(--motion-slow) var(--motion-ease) both",
                }
              : undefined
          }
        />
      </svg>
      <DrawCheck
        animate={animate}
        delay="var(--motion-slow)"
        strokeWidth={2.6}
        className="size-6"
      />
    </span>
  );
}
