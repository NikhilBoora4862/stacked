"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  CalendarIcon,
  FlowIcon,
  HomeIcon,
  LoansIcon,
  PlansIcon,
  RepeatIcon,
} from "@/components/icons";
import { useJustBecame } from "@/components/use-just-became";
import { isCurrent } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { NavIndicator, useNavIndicator } from "./nav-indicator";

const ITEMS: {
  href: string;
  label: string;
  /** The full word, when the label is shortened to fit: added after it. */
  name?: string;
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
  {
    href: "/paycheck",
    label: "Pay",
    name: "Paychecks",
    icon: () => <FlowIcon size={22} />,
  },
  {
    href: "/subscriptions",
    label: "Subs",
    name: "Subscriptions",
    icon: () => <RepeatIcon size={22} />,
  },
  { href: "/loans", label: "Loans", icon: () => <LoansIcon size={22} /> },
];

/**
 * The floating bottom nav on phones and tablets (the sidebar takes over at
 * 1024px). Shaped as in the phone design.
 */
const HREFS = ITEMS.map((i) => i.href);

export function BottomNav() {
  const pathname = usePathname();
  const { index, visible } = useNavIndicator(HREFS);
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-3.5 bottom-[max(24px,env(safe-area-inset-bottom))] z-30 mx-auto grid h-[72px] max-w-[420px] grid-cols-6 rounded-2xl border border-line bg-surface/95 p-1.5 text-xs font-semibold max-[359px]:text-[11px] shadow-float backdrop-blur lg:hidden"
    >
      {/* The current item's highlight slides between items: a sixth of the
          nav's inner width each. */}
      <NavIndicator
        visible={visible}
        className="top-1.5 bottom-1.5 left-1.5 w-[calc((100%-12px)/6)] rounded-[calc(var(--radius-2xl)-6px)] bg-surface-2"
        style={{ transform: `translateX(${index * 100}%)` }}
      />
      {ITEMS.map((item) => (
        <NavItem
          key={item.href}
          {...item}
          active={isCurrent(pathname, item.href)}
        />
      ))}
    </nav>
  );
}

function NavItem({
  href,
  label,
  name,
  icon,
  active,
}: (typeof ITEMS)[number] & { active: boolean }) {
  // The icon pops once when its tab is chosen (not on load).
  const chosen = useJustBecame(active);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      // "Subs" on screen, "Subs, Subscriptions" as its name: the visible word
      // comes first, so "click Subs" in voice control finds it, and a screen
      // reader still hears the full word. (A visually hidden span would put a
      // space before the comma: absolute positioning makes it a block.)
      aria-label={name ? `${label}, ${name}` : undefined}
      className={cn(
        "press relative flex flex-col items-center justify-center gap-1 rounded-[calc(var(--radius-2xl)-6px)] text-ink",
        active && "text-amber-text-strong",
      )}
    >
      {/* Re-keyed when chosen, so the pop starts from 80% (@starting-style). */}
      <span key={chosen ? "chosen" : "rest"} className={cn("grid", chosen && "nav-pop")}>
        {icon(active)}
      </span>
      {label}
    </Link>
  );
}
