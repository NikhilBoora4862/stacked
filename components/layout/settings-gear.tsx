"use client";

import { Settings } from "lucide-react";
import { usePathname } from "next/navigation";
import { isCurrent } from "@/lib/nav";

/** The Settings gear for the sidebar and the phone's top row. */
export function SettingsGear({ size = 17 }: { size?: number }) {
  const on = isCurrent(usePathname(), "/settings");
  return (
    <Settings
      aria-hidden
      size={size}
      strokeWidth={1.8}
      data-on={on || undefined}
      className="shrink-0"
    />
  );
}
