import { cn } from "@/lib/utils";

/**
 * The Stacked bars: a brand-amber top bar and two bars in the current text
 * colour, so the mark works in light and dark mode. Decorative; the
 * "Stacked" wordmark next to it carries the name.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 32"
      aria-hidden
      focusable="false"
      className={cn("h-[18px] w-auto", className)}
    >
      <rect x="4" y="0" width="28" height="8" rx="3" className="fill-amber" />
      <rect x="0" y="12" width="36" height="8" rx="3" fill="currentColor" />
      <rect x="0" y="24" width="36" height="8" rx="3" fill="currentColor" />
    </svg>
  );
}
