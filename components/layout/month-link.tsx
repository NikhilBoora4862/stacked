"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarIcon } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { toMonthParam } from "@/lib/calendar";
import { formatMonthYear, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The link's box, shared with its placeholder in the toolbar so nothing
 * moves when it arrives: 164px fits the widest month ("September 2026" is
 * 161px), and the height follows the pointer like every button.
 */
export const MONTH_LINK_BOX = "h-[38px] w-[164px] shrink-0 pointer-coarse:h-11";

/** "December 2026": opens the calendar on this month. Browser only (reads the clock). */
export function MonthLink() {
  const [today] = useState(() => todayISO());
  return (
    <Link
      href={`/calendar?month=${toMonthParam(today)}`}
      className={cn(buttonVariants({ variant: "outline" }), MONTH_LINK_BOX, "gap-[7px]")}
    >
      <CalendarIcon size={15} />
      {formatMonthYear(today)}
    </Link>
  );
}
