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
    <div aria-busy="true" aria-label="Loading" className="space-y-3">
      <div className="h-7 w-32 animate-pulse rounded-md bg-muted" />
      <div className="h-24 animate-pulse rounded-xl bg-muted" />
      <div className="h-24 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
