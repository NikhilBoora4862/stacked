"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/*
 * The pages this tab has shown since it loaded, so a page can tell a
 * client-side navigation (animate in) from a load or refresh (no motion).
 * Nothing is remembered across reloads.
 */
const seen: string[] = [];

/** Records each page as it's shown. Rendered once, in the root layout. */
export function RouteMemory() {
  const pathname = usePathname();
  useEffect(() => {
    if (seen.at(-1) !== pathname) seen.push(pathname);
  }, [pathname]);
  return null;
}

/**
 * True when `pathname` was reached by navigating from another page in this
 * tab, false on a load or refresh. Read it once, when the page mounts.
 */
export function arrivedByNavigation(pathname: string): boolean {
  return seen.length > 1 || (seen.length === 1 && seen[0] !== pathname);
}
