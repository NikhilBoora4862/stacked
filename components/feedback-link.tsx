import { FEEDBACK_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * "Send feedback": the GitHub issues page, in a new tab. A plain text link
 * (no icon), 44px tall to tap; on About and Your data.
 */
export function FeedbackLink({ className }: { className?: string }) {
  return (
    <a
      href={FEEDBACK_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex min-h-11 items-center justify-self-start text-sm font-semibold text-amber-text underline underline-offset-4",
        className,
      )}
    >
      Send feedback<span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
