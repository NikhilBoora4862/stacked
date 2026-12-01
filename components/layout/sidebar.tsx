import {
  CalendarDaysIcon,
  HouseIcon,
  LayersIcon,
  PlusIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "@/components/logo-mark";
import { NavLink } from "@/components/nav-link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const itemClass =
  "flex h-11 items-center gap-3 rounded-full px-4 text-sm hover:bg-muted aria-[current=page]:bg-muted";

function Item({
  href,
  icon,
  children,
}: {
  href: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <li>
      <NavLink href={href} className={itemClass}>
        {icon}
        {children}
      </NavLink>
    </li>
  );
}

/**
 * Persistent navigation on laptop and desktop (1024px and up). Phones and
 * tablets use the top header instead; only one of the two is ever displayed.
 */
export function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col overflow-y-auto border-r bg-card px-4 py-6 lg:flex xl:w-64">
      <Link
        href="/"
        className="flex h-11 items-center gap-2 px-3 font-display text-3xl"
      >
        <LogoMark className="h-6" />
        Stacked
      </Link>

      <nav aria-label="Main" className="mt-8">
        <ul className="space-y-1">
          <Item href="/" icon={<HouseIcon aria-hidden className="size-4" />}>
            Dashboard
          </Item>
          <Item
            href="/plans"
            icon={<LayersIcon aria-hidden className="size-4" />}
          >
            Plans
          </Item>
          <Item
            href="/calendar"
            icon={<CalendarDaysIcon aria-hidden className="size-4" />}
          >
            Calendar
          </Item>
          <Item
            href="/paycheck"
            icon={<WalletIcon aria-hidden className="size-4" />}
          >
            Paycheck
          </Item>
        </ul>
      </nav>

      <Link
        href="/plans/new"
        className={cn(buttonVariants(), "mt-6 h-11 w-full text-base")}
      >
        <PlusIcon /> Add a plan
      </Link>

      <div className="mt-auto pt-8">
        <nav aria-label="More">
          <ul className="space-y-1">
            <li>
              <NavLink href="/about" className={itemClass}>
                About
              </NavLink>
            </li>
            <li>
              <NavLink href="/data" className={itemClass}>
                Your data
              </NavLink>
            </li>
          </ul>
        </nav>
        <p className="mt-4 px-4 text-xs leading-relaxed text-muted-foreground">
          Your plans stay in this browser.
        </p>
      </div>
    </aside>
  );
}
