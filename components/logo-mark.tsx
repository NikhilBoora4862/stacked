import { cn } from "@/lib/utils";

/**
 * The Stacked bars without the app icon's dark square: an amber top bar
 * (#D97706 in light mode, #F59E0B in dark) and
 * two bars in the current text color, so it works in light and dark mode.
 * Decorative; the "Stacked" wordmark next to it carries the name.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="14 16 36 32"
      aria-hidden
      focusable="false"
      className={cn("h-5 w-auto", className)}
    >
      {/* Deeper amber on light backgrounds (brand kit light version). */}
      <rect
        x="18"
        y="16"
        width="28"
        height="8"
        rx="4"
        className="fill-[#D97706] dark:fill-[#F59E0B]"
      />
      <rect x="14" y="28" width="36" height="8" rx="4" fill="currentColor" />
      <rect x="14" y="40" width="36" height="8" rx="4" fill="currentColor" />
    </svg>
  );
}
