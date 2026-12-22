"use client";

import { CheckIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { avatarColors, storeInitial } from "@/components/store-avatar";
import type { Provider } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useJustBecame } from "./use-just-became";

/*
 * A 64px progress ring: the share of payments made, in the provider's
 * colour, around the store's avatar. It animates to new progress when a
 * payment is marked paid (never on first render). Paid off, the ring is
 * closed and the avatar becomes a green check (popping in only when it just
 * happened). A red dot marks a late payment. All of
 * it is decorative; the text next to the ring says the same.
 */
const VARIANTS = {
  // Desktop "Your plans" card.
  card: {
    radius: 26,
    track: "var(--active)",
    inset: "inset-3 text-[15px] font-bold",
    dot: "bg-red ring-surface",
  },
  // The phone's sideways row, on the page background.
  phone: {
    radius: 27,
    track: "var(--line)",
    inset: "inset-[11px] text-base font-extrabold",
    dot: "bg-badge ring-page",
  },
} as const;

type RingProps = {
  late?: boolean;
  variant: keyof typeof VARIANTS;
  /** The avatar moves between a ring link and the plan page (PlanLink). */
  morph?: "source" | "target";
};

export function PlanRing({
  merchant,
  provider,
  paidCount,
  count,
  ...ring
}: RingProps & {
  merchant: string;
  provider: Provider;
  paidCount: number;
  count: number;
}) {
  return (
    <Ring
      {...ring}
      initial={storeInitial(merchant)}
      share={count > 0 ? paidCount / count : 0}
      paidOff={count > 0 && paidCount === count}
      color={`var(--provider-${provider})`}
      avatar={avatarColors(provider)}
    />
  );
}

/** A loan's or card's ring: the share of its balance paid, in neutral grey. */
export function DebtRing({
  name,
  percentPaid,
  paidOff,
}: {
  name: string;
  percentPaid: number;
  paidOff: boolean;
}) {
  return (
    <Ring
      variant="card"
      initial={storeInitial(name)}
      share={percentPaid / 100}
      paidOff={paidOff}
      color="var(--flow-loans)"
      avatar={{ backgroundColor: "var(--surface-2)", color: "var(--ink)" }}
    />
  );
}

function Ring({
  initial,
  share,
  paidOff,
  color,
  avatar,
  late = false,
  variant,
  morph,
}: RingProps & {
  initial: string;
  /** 0 to 1. */
  share: number;
  paidOff: boolean;
  color: string;
  avatar: CSSProperties;
}) {
  const v = VARIANTS[variant];
  const circumference = 2 * Math.PI * v.radius;
  const done = circumference * share;
  const justPaidOff = useJustBecame(paidOff);
  const morphProps =
    morph === "source"
      ? { "data-morph": "avatar" }
      : morph === "target"
        ? { "data-morph-target": "avatar" }
        : {};
  return (
    <span aria-hidden className="relative block size-16 shrink-0">
      <svg width="64" height="64" viewBox="0 0 64 64" className="-rotate-90">
        <circle
          cx="32"
          cy="32"
          r={v.radius}
          fill="none"
          strokeWidth="5"
          style={{ stroke: v.track }}
        />
        {/* Always drawn, so a new payment animates the arc to its new
            length (--motion-slower, the shared curve); hidden at 0 so the
            round cap doesn't leave a dot. */}
        <circle
          cx="32"
          cy="32"
          r={v.radius}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          className="transition-[stroke-dasharray,opacity] duration-(--motion-slower) ease-motion"
          style={{
            stroke: color,
            strokeDasharray: `${done.toFixed(1)} ${circumference.toFixed(1)}`,
            opacity: done > 0 ? 1 : 0,
          }}
        />
      </svg>
      {paidOff ? (
        <span
          {...morphProps}
          className={cn(
            "absolute grid place-items-center rounded-full bg-paid text-on-paid",
            v.inset,
            justPaidOff &&
              "enter-pop [--enter-delay:var(--motion-base)]",
          )}
        >
          <CheckIcon className="size-5" strokeWidth={2.6} />
        </span>
      ) : (
        <span
          {...morphProps}
          style={avatar}
          className={cn("absolute grid place-items-center rounded-full", v.inset)}
        >
          {initial}
        </span>
      )}
      {late && (
        <span
          className={cn(
            "absolute top-0.5 right-0.5 size-3 rounded-full ring-2",
            v.dot,
          )}
        />
      )}
    </span>
  );
}
