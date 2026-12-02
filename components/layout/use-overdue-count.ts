"use client";

import { useState } from "react";
import { overdueCount } from "@/lib/dashboard";
import { todayISO } from "@/lib/format";
import { usePlans } from "@/lib/hooks";

/** Overdue payments right now; `undefined` while loading. Browser only. */
export function useOverdueCount(): number | undefined {
  const [today] = useState(() => todayISO());
  const plans = usePlans();
  return plans === undefined ? undefined : overdueCount(plans, today);
}
