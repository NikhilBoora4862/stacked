import type { ReactNode } from "react";
import { LoadingSkeleton } from "@/components/browser-only";
import { cn } from "@/lib/utils";
import { PAGE_CONTAINER } from "./container";
import { Toolbar } from "./toolbar";

/**
 * The page's h1. Laptop and up: the 64px top bar with a bottom border and the
 * toolbar on the right. Phones and tablets: a plain heading above the
 * content (the bottom nav and + button stand in for the toolbar). The
 * dashboard hides its title visually on phones, as in the phone design.
 */
export function PageHeader({
  title,
  hideTitleOnPhone = false,
  toolbarBeforeAdd,
}: {
  title: ReactNode;
  hideTitleOnPhone?: boolean;
  /** A page's own action, just before Add plan in the top bar. */
  toolbarBeforeAdd?: ReactNode;
}) {
  return (
    <header className="lg:border-b lg:border-line lg:pt-[env(safe-area-inset-top)]">
      <div
        className={cn(
          PAGE_CONTAINER,
          "flex flex-wrap items-center justify-between gap-3 lg:min-h-16",
          hideTitleOnPhone ? "max-lg:p-0" : "pt-5 lg:pt-0",
        )}
      >
        <h1
          className={cn(
            // wrap-anywhere: a store name can be one long word.
            "min-w-0 text-[22px] leading-tight font-bold tracking-[-0.01em] wrap-anywhere lg:text-lg",
            hideTitleOnPhone && "max-lg:sr-only",
          )}
        >
          {title}
        </h1>
        <Toolbar className="hidden lg:flex" beforeAdd={toolbarBeforeAdd} />
      </div>
    </header>
  );
}

/** The content column under the header. */
export function PageBody({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        PAGE_CONTAINER,
        "pt-4 pb-10 lg:pt-[22px] lg:pb-12",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Loading state for pages whose header depends on stored data. `title` is
 * the page's h1 in the server-rendered HTML (visually hidden: the real
 * header replaces it once the data is in), so every route has exactly one.
 */
export function PageSkeleton({ title }: { title?: string }) {
  return (
    <>
      {title && <h1 className="sr-only">{title}</h1>}
      <div aria-hidden className="lg:min-h-16 lg:border-b lg:border-line" />
      <PageBody>
        <LoadingSkeleton />
      </PageBody>
    </>
  );
}
