"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { Glide } from "@/components/glide";
import { indicatorPosition } from "@/lib/nav";

/**
 * Where a nav's indicator is: the current item, or (faded out) the last
 * one, so it slides from there when an item becomes current again.
 */
export function useNavIndicator(hrefs: readonly string[]) {
  const pathname = usePathname();
  const [last, setLast] = useState(0);
  const position = indicatorPosition(hrefs, pathname, last);
  // Adjusting state during render: remember the last current item.
  if (position.visible && position.index !== last) setLast(position.index);
  return position;
}

/** The highlight behind a nav's current item: the shared Glide. */
export const NavIndicator = Glide;

/** The sidebar's indicator: rows `step` px apart, inside a relative list. */
export function SidebarIndicator({
  hrefs,
  rowHeight,
  step,
}: {
  hrefs: readonly string[];
  rowHeight: number;
  step: number;
}) {
  const { index, visible } = useNavIndicator(hrefs);
  return (
    <li aria-hidden className="contents">
      <NavIndicator
        visible={visible}
        className="inset-x-0 top-0 rounded-md bg-active"
        style={{ height: rowHeight, transform: `translateY(${index * step}px)` }}
      />
    </li>
  );
}
