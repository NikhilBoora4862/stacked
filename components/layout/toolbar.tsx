import Link from "next/link";
import type { ReactNode } from "react";
import { BrowserOnly } from "@/components/browser-only";
import { DownloadIcon, PlusIcon } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BellMenu, BellPlaceholder } from "./bell-menu";
import { MONTH_LINK_BOX, MonthLink } from "./month-link";
import { SampleDataPill, SampleDataPillPlaceholder } from "./sample-data-pill";

/**
 * Top-bar actions on laptop and up: the bell, this month, Sample data
 * (while it's on), Export data, then `beforeAdd` (the dashboard's "Can I
 * afford it?"), then Add plan.
 */
export function Toolbar({
  className,
  beforeAdd,
}: {
  className?: string;
  beforeAdd?: ReactNode;
}) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <BrowserOnly fallback={<BellPlaceholder variant="toolbar" />}>
        <BellMenu variant="toolbar" />
      </BrowserOnly>
      <BrowserOnly
        fallback={
          <>
            <span aria-hidden className={MONTH_LINK_BOX} />
            <SampleDataPillPlaceholder />
          </>
        }
      >
        <MonthLink />
        <SampleDataPill />
      </BrowserOnly>
      <Link
        href="/data"
        className={cn(buttonVariants({ variant: "outline" }), "gap-[7px]")}
      >
        <DownloadIcon size={15} />
        Export data
      </Link>
      {beforeAdd}
      <Link
        href="/plans/new"
        className={cn(buttonVariants(), "turn-host gap-1.5 px-[15px]")}
      >
        <PlusIcon size={15} className="turn" />
        Add plan
      </Link>
    </div>
  );
}
