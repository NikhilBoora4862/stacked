"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarIcon } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { toMonthParam } from "@/lib/calendar";
import { formatMonthYear, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

/** "December 2026": opens the calendar on this month. Browser only (reads the clock). */
export function MonthLink() {
  const [today] = useState(() => todayISO());
  return (
    <Link
      href={`/calendar?month=${toMonthParam(today)}`}
      className={cn(buttonVariants({ variant: "outline" }), "gap-[7px]")}
    >
      <CalendarIcon size={15} />
      {formatMonthYear(today)}
    </Link>
  );
}
