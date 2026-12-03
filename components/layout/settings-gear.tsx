"use client";

import { Settings } from "lucide-react";
import { usePathname } from "next/navigation";
import { isCurrent } from "@/lib/nav";
import { cn } from "@/lib/utils";

/**
 * The Settings gear for the sidebar and the phone's top row. It turns 90°
 * (--motion-slow) when Settings opens, and back when you leave. On a load
 * or refresh it's simply in place: a transition only runs on a change.
 */
export function SettingsGear({ size = 17 }: { size?: number }) {
  const on = isCurrent(usePathname(), "/settings");
  return (
    <Settings
      aria-hidden
      size={size}
      strokeWidth={1.8}
      className={cn(
        "shrink-0 transition-[rotate] duration-(--motion-slow) ease-motion",
        on && "rotate-90",
      )}
    />
  );
}
