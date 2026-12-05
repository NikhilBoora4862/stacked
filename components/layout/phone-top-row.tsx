import { Suspense } from "react";
import { BrowserOnly } from "@/components/browser-only";
import { cn } from "@/lib/utils";
import { BellMenu, BellPlaceholder } from "./bell-menu";
import { PAGE_CONTAINER } from "./container";
import { SearchField, SearchFieldWithQuery } from "./search-field";
import { SettingsLink } from "./settings-link";

/**
 * Phones and tablets: the bell (a red dot when something needs you; it
 * opens the list: overdue payments, trials ending, renewals tomorrow, price
 * rises), the plan search and Settings. The bell and gear are circles.
 */
export function PhoneTopRow() {
  // A <header> (the banner landmark), so the bell and search are reachable
  // by landmark like the rest of the page.
  return (
    <header
      className={cn(PAGE_CONTAINER, "flex items-center gap-2.5 pt-[calc(20px+env(safe-area-inset-top))] lg:hidden")}
    >
      <BrowserOnly fallback={<BellPlaceholder variant="phone" />}>
        <BellMenu variant="phone" />
      </BrowserOnly>
      <Suspense fallback={<SearchField id="phone-search" className="flex-1" />}>
        <SearchFieldWithQuery id="phone-search" className="flex-1" />
      </Suspense>
      <SettingsLink />
    </header>
  );
}
