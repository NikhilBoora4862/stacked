"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { isCurrent } from "@/lib/nav";
import { cn } from "@/lib/utils";

/**
 * A sidebar row: icon, label, and an optional trailing badge. The current
 * row's highlight is the list's sliding SidebarIndicator, behind it.
 */
export function SidebarLink({
  href,
  icon,
  badge,
  size = "main",
  children,
}: {
  href: string;
  icon: ReactNode;
  badge?: ReactNode;
  size?: "main" | "small";
  children: ReactNode;
}) {
  const current = isCurrent(usePathname(), href);
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "relative flex items-center justify-between gap-2 rounded-md px-2.5 text-nav transition-colors duration-(--motion-fast) hover:bg-surface-2 hover:text-ink",
        size === "main" ? "h-[38px]" : "h-9",
        current && "font-semibold text-ink hover:bg-transparent",
      )}
    >
      <span className="flex items-center gap-[11px]">
        {icon}
        {children}
      </span>
      {badge}
    </Link>
  );
}
