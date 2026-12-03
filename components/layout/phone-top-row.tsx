import Link from "next/link";
import { Suspense } from "react";
import { BrowserOnly } from "@/components/browser-only";
import { BellIcon } from "@/components/icons";
import { Tip } from "@/components/tip";
import { cn } from "@/lib/utils";
import { BellStatus } from "./bell-status";
import { PAGE_CONTAINER } from "./container";
import { SearchField, SearchFieldWithQuery } from "./search-field";
import { SettingsLink } from "./settings-link";

/**
 * Phones and tablets: the bell (jumps to what's coming up, with a red dot
 * when something is overdue), the plan search and Settings. Shapes follow
 * the phone design: a round bell and a rounded search field; the gear
 * matches the bell.
 */
export function PhoneTopRow() {
  // A <header> (the banner landmark), so the bell and search are reachable
  // by landmark like the rest of the page.
  return (
    <header
      className={cn(PAGE_CONTAINER, "flex items-center gap-2.5 pt-5 lg:hidden")}
    >
      <Link
        href="/#coming-up"
        className="press tip-host relative grid size-12 flex-none place-items-center rounded-full border border-line bg-surface text-ink hover:bg-surface-2"
      >
        <BellIcon size={20} />
        <span className="sr-only">Coming up</span>
        <Tip align="start">Coming up</Tip>
        <BrowserOnly fallback={null}>
          <BellStatus />
        </BrowserOnly>
      </Link>
      <Suspense fallback={<SearchField id="phone-search" className="flex-1" />}>
        <SearchFieldWithQuery id="phone-search" className="flex-1" />
      </Suspense>
      <SettingsLink />
    </header>
  );
}
