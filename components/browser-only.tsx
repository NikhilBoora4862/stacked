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

export function LoadingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-4">
      <div className="h-10 w-56 animate-pulse rounded-full bg-muted" />
      <div className="h-40 animate-pulse rounded-2xl bg-card" />
      <div className="h-28 animate-pulse rounded-2xl bg-card" />
    </div>
  );
}
