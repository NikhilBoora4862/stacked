import Link from "next/link";
import { BrowserOnly } from "@/components/browser-only";
import {
  BookIcon,
  CalendarIcon,
  DataIcon,
  FlowIcon,
  HomeIcon,
  PlansIcon,
  SearchIcon,
} from "@/components/icons";
import { LogoMark } from "@/components/logo-mark";
import { OverdueBadge } from "./overdue-badge";
import { SampleDataNote } from "./sample-data-note";
import { SidebarLink } from "./sidebar-link";

/**
 * Persistent navigation on laptop and desktop (1024px and up). Phones and
 * tablets use the bottom nav instead; only one is ever displayed, so screen
 * readers see one "Main" nav.
 */
export function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-[232px] flex-col gap-[18px] overflow-y-auto border-r border-line bg-sidebar px-3 py-[18px] lg:flex">
      <div className="flex items-center justify-between px-2">
        <Link
          href="/"
          className="flex items-center gap-[9px] rounded-md text-[17px] font-bold"
        >
          <LogoMark />
          Stacked
        </Link>
        <Link
          href="/plans#search"
          aria-label="Search plans"
          className="grid size-8 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"
        >
          <SearchIcon />
        </Link>
      </div>

      <nav aria-label="Main" className="text-[14.5px]">
        <ul className="flex flex-col gap-0.5">
          <li>
            <SidebarLink href="/" icon={<HomeIcon />}>
              Dashboard
            </SidebarLink>
          </li>
          <li>
            <SidebarLink
              href="/plans"
              icon={<PlansIcon />}
              badge={
                <BrowserOnly fallback={null}>
                  <OverdueBadge />
                </BrowserOnly>
              }
            >
              Plans
            </SidebarLink>
          </li>
          <li>
            <SidebarLink href="/calendar" icon={<CalendarIcon />}>
              Calendar
            </SidebarLink>
          </li>
          <li>
            <SidebarLink href="/paycheck" icon={<FlowIcon />}>
              Paycheck
            </SidebarLink>
          </li>
        </ul>
      </nav>

      <div className="mt-auto flex flex-col gap-0.5 text-sm">
        <nav aria-label="More">
          <ul className="flex flex-col gap-0.5">
            <li>
              <SidebarLink href="/data" icon={<DataIcon />} size="small">
                Your data
              </SidebarLink>
            </li>
            <li>
              <SidebarLink href="/about" icon={<BookIcon />} size="small">
                About
              </SidebarLink>
            </li>
          </ul>
        </nav>
        <SampleDataNote className="mx-1 mt-2.5" />
      </div>
    </aside>
  );
}
