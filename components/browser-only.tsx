import { Suspense, type ReactNode } from "react";
import { BrowserGate } from "./browser-gate";

/**
 * Renders children only in the browser. During prerender the gate suspends
 * and `fallback` becomes the static HTML, so IndexedDB is never touched on
 * the server.
 */
export function BrowserOnly({
  children,
  fallback = <LoadingSkeleton />,
}: {
  children: ReactNode;
  fallback?: ReactNode;
}) {
  return (
    <Suspense fallback={fallback}>
      <BrowserGate>{children}</BrowserGate>
    </Suspense>
  );
}

/**
 * At least a screen tall, so the footer starts below the fold and doesn't
 * jump when the real (taller or shorter) content replaces it.
 */
export function LoadingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="min-h-svh space-y-4">
      <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-4">
        <div className="h-28 animate-pulse rounded-xl bg-surface" />
        <div className="hidden h-28 animate-pulse rounded-xl bg-surface md:block" />
      </div>
      <div className="h-56 animate-pulse rounded-2xl bg-surface" />
    </div>
  );
}
