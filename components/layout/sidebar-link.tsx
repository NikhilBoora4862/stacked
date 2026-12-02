"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** True when `href` is the current page or a page under it. */
export function isCurrent(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** A sidebar row: icon, label, and an optional trailing badge. */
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
        "flex items-center justify-between gap-2 rounded-md px-2.5 text-nav hover:bg-surface-2 hover:text-ink",
        size === "main" ? "h-[38px]" : "h-9",
        current && "bg-active font-semibold text-ink hover:bg-active",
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
