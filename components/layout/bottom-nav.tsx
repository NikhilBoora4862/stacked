"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  CalendarIcon,
  FlowIcon,
  HomeIcon,
  PlansIcon,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { isCurrent } from "./sidebar-link";

const ITEMS: {
  href: string;
  label: string;
  icon: (active: boolean) => ReactNode;
}[] = [
  {
    href: "/",
    label: "Home",
    icon: (active) => <HomeIcon size={22} solid={active} />,
  },
  { href: "/plans", label: "Plans", icon: () => <PlansIcon size={22} /> },
  {
    href: "/calendar",
    label: "Calendar",
    icon: () => <CalendarIcon size={22} />,
  },
  { href: "/paycheck", label: "Paychecks", icon: () => <FlowIcon size={22} /> },
];

/**
 * The floating bottom nav on phones and tablets (the sidebar takes over at
 * 1024px). Shaped as in the phone design.
 */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-3.5 bottom-[max(24px,env(safe-area-inset-bottom))] z-30 mx-auto grid h-[72px] max-w-[420px] grid-cols-4 rounded-[36px] border border-line bg-surface/95 p-1.5 text-xs font-semibold shadow-[0_10px_30px_-12px_rgba(22,24,29,0.25)] backdrop-blur lg:hidden"
    >
      {ITEMS.map(({ href, label, icon }) => {
        const active = isCurrent(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-col items-center justify-center gap-1 rounded-[30px] text-ink",
              active && "bg-surface-2 text-amber-text-strong",
            )}
          >
            {icon(active)}
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
