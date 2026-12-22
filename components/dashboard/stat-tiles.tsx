import Link from "next/link";
import type { ReactNode } from "react";
import {
  AlertIcon,
  CalendarIcon,
  PlansIcon,
  WalletIcon,
} from "@/components/icons";
import { Money } from "@/components/money";
import type { StatTile, StatTileKey } from "@/lib/dashboard";
import { cn } from "@/lib/utils";

/** Each tile's icon chip: a tinted square with a line icon. */
const CHIP: Record<StatTileKey, { className: string; icon: ReactNode }> = {
  total: {
    className: "bg-surface-2 text-ink dark:bg-active",
    icon: <PlansIcon size={18} strokeWidth={2} />,
  },
  month: {
    className: "bg-amber-bg text-amber-text",
    icon: <CalendarIcon size={18} strokeWidth={2} />,
  },
  overdue: {
    className: "bg-red-bg text-red",
    icon: <AlertIcon size={18} strokeWidth={2} />,
  },
  left: {
    className: "bg-green-bg text-green",
    icon: <WalletIcon size={18} strokeWidth={2} />,
  },
};

/** Count-up memory keys; Total owed shares its key with the phone's card. */
const TILE_MEMORY: Record<StatTileKey, string> = {
  total: "total-owed",
  month: "due-this-month",
  overdue: "overdue",
  left: "left-from-check",
};

/** The tiles whose amount morphs (Text Morph) rather than counting. */
const MORPHS = new Set<StatTileKey>(["total", "left"]);

/** Where each tile opens: the page with the detail behind its number. */
const TILE_HREF: Record<StatTileKey, string> = {
  total: "/plans",
  month: "/calendar",
  overdue: "/plans?show=overdue",
  left: "/paycheck",
};

/**
 * The four summary tiles: label, icon chip, big amount, one line of context.
 * Sized by the width they get, not the screen: 4 across from 880px, 2 from
 * 400px, otherwise 1 (never 3 and an orphan). Each tile opens the page
 * behind its number (a stretched link on the label) and lifts like a card.
 */
export function StatTiles({
  tiles,
  animate = true,
  className,
}: {
  tiles: StatTile[];
  /** Count up when a total changes. Off for the landing page's preview. */
  animate?: boolean;
  className?: string;
}) {
  return (
    <TileGrid className={className}>
      {tiles.map((tile) => (
        <Tile
          key={tile.key}
          href={TILE_HREF[tile.key]}
          label={tile.label}
          chip={CHIP[tile.key]}
          tone={tile.tone === "danger" ? "danger" : "default"}
          animateTone={animate}
          context={tile.context}
        >
          {tile.cents === null ? (
            <span className="text-muted">Not set</span>
          ) : (
            <Money
              cents={tile.cents}
              signed
              // The headline totals (owed, and what's left of the check)
              // morph to their new value; the others count.
              morph={animate && MORPHS.has(tile.key) ? TILE_MEMORY[tile.key] : undefined}
              countUp={animate && !MORPHS.has(tile.key) ? TILE_MEMORY[tile.key] : undefined}
            />
          )}
        </Tile>
      ))}
    </TileGrid>
  );
}

/**
 * The grid summary tiles sit in (a container query on its own width).
 * `compact`: two across even on a phone, for short values.
 */
export function TileGrid({
  label = "Summary",
  compact = false,
  className,
  children,
}: {
  label?: string;
  compact?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={label} className={cn("@container", className)}>
      <dl
        className={cn(
          "grid gap-3.5 @min-[880px]:grid-cols-4",
          compact ? "grid-cols-2 gap-2.5 @min-[400px]:gap-3.5" : "grid-cols-1 @min-[400px]:grid-cols-2",
        )}
      >
        {children}
      </dl>
    </section>
  );
}

/**
 * One summary tile: the label (a stretched link to the page behind it), a
 * tinted icon chip, the big value and a line of context. Shared by the
 * dashboard and the Subscriptions page.
 */
export function Tile({
  href,
  label,
  chip,
  tone = "default",
  animateTone = true,
  context,
  valueClassName,
  children,
}: {
  href: string;
  label: string;
  chip: { className: string; icon: ReactNode };
  tone?: "default" | "danger";
  animateTone?: boolean;
  context: ReactNode;
  /** A smaller size where long amounts have to fit (Loans on a phone). */
  valueClassName?: string;
  children: ReactNode;
}) {
  return (
    <div className="lift relative flex flex-col rounded-xl border border-line bg-surface px-[18px] pt-[18px] pb-4 shadow-card">
      <dt className="flex items-start justify-between gap-2.5">
        <Link
          href={href}
          className="text-sm font-semibold text-muted outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-amber-text"
        >
          {label}
        </Link>
        <span
          aria-hidden
          className={cn(
            "grid size-[34px] shrink-0 place-items-center rounded-lg",
            chip.className,
          )}
        >
          {chip.icon}
        </span>
      </dt>
      {/* The colour eases as long as the count does (--motion-slow):
          paying the last overdue payment counts Overdue down to $0.00 as
          its red fades to ink, and Undo runs it back. */}
      <dd
        className={cn(
          "mt-1.5 text-[27px] leading-tight font-extrabold tracking-[-0.02em]",
          animateTone && "transition-colors duration-(--motion-slow) ease-motion",
          tone === "danger" ? "text-red" : "text-ink",
          valueClassName,
        )}
      >
        {children}
      </dd>
      <dd className="mt-1 text-[13px] text-muted wrap-anywhere">{context}</dd>
    </div>
  );
}
