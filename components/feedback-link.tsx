import { FEEDBACK_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * "Send feedback": the GitHub issues page, in a new tab. A plain text link
 * (no icon), 44px tall to tap; on About and Your data. A faint resting
 * underline, and the full one draws left to right on hover or keyboard
 * focus (.link-draw).
 */
export function FeedbackLink({ className }: { className?: string }) {
  return (
    <a
      href={FEEDBACK_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "link-draw-host inline-flex min-h-11 items-center justify-self-start text-sm font-semibold text-amber-text",
        className,
      )}
    >
      <span className="link-draw link-draw-rest">Send feedback</span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
