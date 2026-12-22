import Link from "next/link";
import { BrowserOnly } from "@/components/browser-only";
import {
  BookIcon,
  CalendarIcon,
  DataIcon,
  FlowIcon,
  HomeIcon,
  LoansIcon,
  PlansIcon,
  RepeatIcon,
  SearchIcon,
} from "@/components/icons";
import { LogoMark } from "@/components/logo-mark";
import { Tip } from "@/components/tip";
import { OverdueBadge } from "./overdue-badge";
import { SettingsGear } from "./settings-gear";
import { SidebarIndicator } from "./nav-indicator";
import { SidebarLink } from "./sidebar-link";

const MAIN_HREFS = ["/", "/plans", "/calendar", "/paycheck", "/subscriptions", "/loans"];
const MORE_HREFS = ["/settings", "/data", "/about"];

/**
 * Persistent navigation on laptop and desktop (1024px and up). Phones and
 * tablets use the bottom nav instead; only one is ever displayed, so screen
 * readers see one "Main" nav. While sample data is on, the way out is in
 * the top bar (SampleDataPill).
 */
export function Sidebar() {
  return (
    <>
      {/* The column's background, down the whole page: the sidebar itself is
          one window tall, which on paper or in a full-page screenshot ended
          partway down. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 hidden w-[232px] border-r border-line bg-sidebar lg:block"
      />
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[232px] flex-col gap-[18px] overflow-y-auto border-r border-line bg-sidebar px-3 pt-[calc(18px+env(safe-area-inset-top))] pb-[calc(18px+env(safe-area-inset-bottom))] lg:flex">
        <div className="flex items-center justify-between px-2">
          <Link
            href="/"
            className="flex items-center gap-[9px] rounded-md text-[17px] font-bold hover:opacity-80 active:opacity-60"
          >
            <LogoMark />
            Stacked
          </Link>
          <Link
            href="/plans#search"
            aria-label="Search plans"
            className="press tip-host grid size-8 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"
          >
            <SearchIcon />
            <Tip align="end">Search plans</Tip>
          </Link>
        </div>

        <nav aria-label="Main" className="text-[14.5px]">
          <ul className="relative flex flex-col gap-0.5">
            {/* 38px rows, 2px apart. */}
            <SidebarIndicator hrefs={MAIN_HREFS} rowHeight={38} step={40} />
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
            <li>
              <SidebarLink href="/subscriptions" icon={<RepeatIcon />}>
                Subscriptions
              </SidebarLink>
            </li>
            <li>
              <SidebarLink href="/loans" icon={<LoansIcon />}>
                Loans
              </SidebarLink>
            </li>
          </ul>
        </nav>

        <div className="mt-auto flex flex-col gap-0.5 text-sm">
          <nav aria-label="More">
            <ul className="relative flex flex-col gap-0.5">
              {/* 36px rows, 2px apart. */}
              <SidebarIndicator hrefs={MORE_HREFS} rowHeight={36} step={38} />
              <li>
                <SidebarLink href="/settings" icon={<SettingsGear />} size="small">
                  Settings
                </SidebarLink>
              </li>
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
        </div>
      </aside>
    </>
  );
}
