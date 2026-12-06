"use client";

import dynamic from "next/dynamic";
import { createContext, useContext, useState } from "react";
import { BellIcon } from "@/components/icons";
import { useIdleOrNow } from "@/components/lazy";
import { Tip } from "@/components/tip";
import { overdueCount } from "@/lib/dashboard";
import { todayISO } from "@/lib/format";
import { usePlans, useSubscriptions } from "@/lib/hooks";
import { subscriptionAlerts } from "@/lib/subscriptions";
import { cn } from "@/lib/utils";

/** Where a subscription's alert goes: its card on the Subscriptions page. */
export function subscriptionHref(id: string): string {
  return `/subscriptions#sub-${encodeURIComponent(id)}`;
}

/** Where "Did you cancel …?" goes: the question, at the top of Subscriptions. */
export function trialQuestionHref(id: string): string {
  return `/subscriptions#ask-${encodeURIComponent(id)}`;
}

export const SHAPE = {
  phone:
    "size-12 flex-none rounded-full border border-line bg-surface text-ink hover:bg-surface-2",
  toolbar:
    "size-[38px] pointer-coarse:size-11 rounded-lg border border-line-2 bg-surface text-ink hover:bg-surface-2",
};

export const DOT = {
  phone: "top-2.5 right-[11px]",
  toolbar: "top-[7px] right-[8px]",
};

/** The bell before the data loads: the same button, with nothing to show. */
export function BellPlaceholder({ variant }: { variant: "phone" | "toolbar" }) {
  return (
    <span aria-hidden className={cn("grid place-items-center", SHAPE[variant])}>
      <BellIcon size={variant === "phone" ? 20 : 17} />
    </span>
  );
}

type Plain = {
  variant: "phone" | "toolbar";
  count: number;
  onOpen: () => void;
  onFocusChange: (focused: boolean) => void;
};

/** The plain bell's props, so next/dynamic's loading state can draw it. */
const PlainContext = createContext<Plain | null>(null);

/**
 * The bell's list, with Base UI's Popover (bell-popover.tsx). Loaded when
 * the browser is idle, or on the first click; until then, and while it
 * loads, the plain button below stands in, looking the same.
 */
const BellPopover = dynamic(() => import("./bell-popover"), {
  ssr: false,
  loading: function Loading() {
    const plain = useContext(PlainContext);
    return plain ? <PlainBell {...plain} /> : null;
  },
});

/**
 * The bell: a red dot when something needs you, and a list of what: an
 * overdue payment, a free trial that ended (Did you cancel?), one ending
 * within 3 days, a subscription that
 * renews tomorrow, a price that went up in the last 30 days. Nothing is
 * pushed to the device; it's only what the bell shows when you open it.
 */
export function BellMenu({ variant }: { variant: "phone" | "toolbar" }) {
  const [today] = useState(() => todayISO());
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const plans = usePlans();
  const subs = useSubscriptions();
  const overdue = plans ? overdueCount(plans, today) : 0;
  const alerts = subs ? subscriptionAlerts(subs, today) : [];
  const count = (overdue > 0 ? 1 : 0) + alerts.length;
  const load = useIdleOrNow(open);
  const plain: Plain = {
    variant,
    count,
    onOpen: () => setOpen(true),
    onFocusChange: setFocused,
  };

  if (!load) return <PlainBell {...plain} />;
  return (
    <PlainContext value={plain}>
      <BellPopover
        variant={variant}
        overdue={overdue}
        alerts={alerts}
        count={count}
        open={open}
        setOpen={setOpen}
        takeFocus={focused}
      />
    </PlainContext>
  );
}

/** The bell as a plain button, before its list has loaded. */
function PlainBell({ variant, count, onOpen, onFocusChange }: Plain) {
  return (
    <button
      type="button"
      aria-label={count ? `Updates, ${count} new` : "Updates"}
      aria-haspopup="dialog"
      aria-expanded={false}
      onClick={onOpen}
      onFocus={() => onFocusChange(true)}
      onBlur={() => onFocusChange(false)}
      className={cn("press tip-host relative grid place-items-center", SHAPE[variant])}
    >
      <BellIcon size={variant === "phone" ? 20 : 17} />
      <Tip align={variant === "phone" ? "start" : "center"}>Updates</Tip>
      {count > 0 && (
        <span
          aria-hidden
          className={cn("absolute size-2 rounded-full bg-badge", DOT[variant])}
        />
      )}
    </button>
  );
}
