"use client";

import { Popover } from "@base-ui/react/popover";
import { TrendingUpIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { AlertIcon, BellIcon, CalendarIcon, ClockIcon } from "@/components/icons";
import { Tip } from "@/components/tip";
import type { SubscriptionAlert, SubscriptionAlertKind } from "@/lib/subscriptions";
import { cn } from "@/lib/utils";
import { DOT, SHAPE, subscriptionHref, trialQuestionHref } from "./bell-menu";

/**
 * The bell's list (see BellMenu), with Base UI's Popover and its
 * positioning. Loaded on its own, when the browser is idle or on the first
 * click, so it isn't in every page's first-load JavaScript. It takes over
 * from the plain button, keeping focus if the button had it.
 */
export default function BellPopover({
  variant,
  overdue,
  alerts,
  count,
  open,
  setOpen,
  takeFocus,
}: {
  variant: "phone" | "toolbar";
  overdue: number;
  alerts: SubscriptionAlert[];
  count: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  takeFocus: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (takeFocus) trigger.current?.focus();
  }, [takeFocus]);
  const close = () => setOpen(false);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        ref={trigger}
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
                    href={
                      a.kind === "trial-ended"
                        ? trialQuestionHref(a.subscriptionId)
                        : subscriptionHref(a.subscriptionId)
                    }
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
  "trial-ended": <ClockIcon size={17} strokeWidth={2} />,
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
        className="lift-row flex min-h-11 items-start gap-2.5 rounded-[calc(var(--radius-xl)-7px)] px-2.5 py-2 outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-amber-text"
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
