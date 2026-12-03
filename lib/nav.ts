/*
 * Which navigation item is current. Pure, so the sliding indicator's
 * position can be tested without a router.
 */

/** True when `href` is the current page or a page under it. */
export function isCurrent(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The index of the current item in `hrefs`, or -1 when none is (e.g. /about from the main nav). */
export function currentIndex(hrefs: readonly string[], pathname: string): number {
  return hrefs.findIndex((href) => isCurrent(pathname, href));
}

/**
 * Where a nav's sliding indicator sits: the current item's index, and
 * whether it shows at all. With no current item it fades out where it was,
 * so it slides from there (not from the top) when one becomes current.
 */
export function indicatorPosition(
  hrefs: readonly string[],
  pathname: string,
  previousIndex = 0,
): { index: number; visible: boolean } {
  const index = currentIndex(hrefs, pathname);
  return index === -1
    ? { index: previousIndex, visible: false }
    : { index, visible: true };
}
