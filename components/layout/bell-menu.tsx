"use client";

import { Popover } from "@base-ui/react/popover";
import { TrendingUpIcon } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AlertIcon, BellIcon, CalendarIcon, ClockIcon } from "@/components/icons";
import { Tip } from "@/components/tip";
import { overdueCount } from "@/lib/dashboard";
import { todayISO } from "@/lib/format";
import { usePlans, useSubscriptions } from "@/lib/hooks";
import {
  subscriptionAlerts,
  type SubscriptionAlertKind,
} from "@/lib/subscriptions";
import { cn } from "@/lib/utils";

/** Where a subscription's alert goes: its card on the Subscriptions page. */
export function subscriptionHref(id: string): string {
  return `/subscriptions#sub-${encodeURIComponent(id)}`;
}

const SHAPE = {
  phone:
    "size-12 flex-none rounded-full border border-line bg-surface text-ink hover:bg-surface-2",
  toolbar:
    "size-[38px] rounded-lg border border-line-2 bg-surface text-ink hover:bg-surface-2",
};

const DOT = {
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

/**
 * The bell: a red dot when something needs you, and a list of what: an
 * overdue payment, a free trial ending within 3 days, a subscription that
 * renews tomorrow, a price that went up in the last 30 days. Nothing is
 * pushed to the device; it's only what the bell shows when you open it.
 */
export function BellMenu({ variant }: { variant: "phone" | "toolbar" }) {
  const [today] = useState(() => todayISO());
  const [open, setOpen] = useState(false);
  const plans = usePlans();
  const subs = useSubscriptions();
  const overdue = plans ? overdueCount(plans, today) : 0;
  const alerts = subs ? subscriptionAlerts(subs, today) : [];
  const count = (overdue > 0 ? 1 : 0) + alerts.length;

  const close = () => setOpen(false);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={count ? `Updates, ${count} new` : "Updates"}
        className={cn(
          "press tip-host relative grid place-items-center",
          SHAPE[variant],
        )}
      >
        <BellIcon size={variant === "phone" ? 20 : 17} />
        <Tip align={variant === "phone" ? "start" : "center"}>Updates</Tip>
        {count > 0 && (
          <span
            aria-hidden
            className={cn("absolute size-2 rounded-full bg-badge", DOT[variant])}
          />
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align={variant === "phone" ? "start" : "end"}
          sideOffset={8}
          collisionPadding={16}
          className="z-40"
        >
          <Popover.Popup className="w-[min(22rem,calc(100vw-2rem))] origin-(--transform-origin) rounded-xl border border-line bg-surface p-1.5 text-ink shadow-pop dialog-popup outline-none">
            <Popover.Title className="px-2.5 pt-1.5 pb-1 text-sm font-bold">
              Updates
            </Popover.Title>
            {count === 0 ? (
              <p className="px-2.5 pt-0.5 pb-2.5 text-sm text-muted">
                Nothing needs you right now.
              </p>
            ) : (
              <ul className="flex flex-col">
                {overdue > 0 && (
                  <Item
                    href="/#coming-up"
                    onNavigate={close}
                    icon={<AlertIcon size={17} strokeWidth={2} />}
                    tone="red"
                    title={
                      overdue === 1
                        ? "1 payment is overdue"
                        : `${overdue} payments are overdue`
                    }
                    detail="See Coming up"
                  />
                )}
                {alerts.map((a) => (
                  <Item
                    key={`${a.kind}-${a.subscriptionId}`}
                    href={subscriptionHref(a.subscriptionId)}
                    onNavigate={close}
                    icon={ICON[a.kind]}
                    tone={a.kind === "renews-tomorrow" ? "neutral" : "amber"}
                    title={a.title}
                    detail={a.detail}
                  />
                ))}
              </ul>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

const ICON: Record<SubscriptionAlertKind, ReactNode> = {
  "trial-ending": <ClockIcon size={17} strokeWidth={2} />,
  "renews-tomorrow": <CalendarIcon size={17} strokeWidth={2} />,
  "price-up": <TrendingUpIcon aria-hidden className="size-[17px]" strokeWidth={2} />,
};

const TONE = {
  red: "bg-red-bg text-red",
  amber: "bg-amber-bg text-amber-text",
  neutral: "bg-surface-2 text-ink",
};

function Item({
  href,
  onNavigate,
  icon,
  tone,
  title,
  detail,
}: {
  href: string;
  onNavigate: () => void;
  icon: ReactNode;
  tone: keyof typeof TONE;
  title: string;
  detail: string;
}) {
  return (
    <li>
      <Link
        href={href}
        onClick={onNavigate}
        className="lift-row flex min-h-11 items-start gap-2.5 rounded-[calc(var(--radius-xl)-7px)] px-2.5 py-2 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber-text"
      >
        <span
          aria-hidden
          className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-md", TONE[tone])}
        >
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{title}</span>
          <span className="block text-[13px] text-muted">{detail}</span>
        </span>
      </Link>
    </li>
  );
}
