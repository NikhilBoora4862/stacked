"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tip } from "@/components/tip";
import { isCurrent } from "@/lib/nav";
import { SettingsGear } from "./settings-gear";

/** The phone top row's Settings button: a 48px circle like the bell. */
export function SettingsLink() {
  const current = isCurrent(usePathname(), "/settings");
  return (
    <Link
      href="/settings"
      aria-label="Settings"
      aria-current={current ? "page" : undefined}
      className="press tip-host grid size-12 flex-none place-items-center rounded-full border border-line bg-surface text-ink hover:bg-surface-2"
    >
      <SettingsGear size={20} />
      <Tip align="end">Settings</Tip>
    </Link>
  );
}
