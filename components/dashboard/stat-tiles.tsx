import Link from "next/link";
import type { ReactNode } from "react";
import {
  AlertIcon,
  CalendarIcon,
  PlansIcon,
  WalletIcon,
} from "@/components/icons";
import type { StatTile, StatTileKey } from "@/lib/dashboard";
import { formatSignedCents } from "@/lib/format";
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

/**
 * The four summary tiles: label, icon chip, big amount, one line of context.
 * Sized by the width they get, not the screen: 4 across from 880px, 2 from
 * 400px, otherwise 1 (never 3 and an orphan).
 */
export function StatTiles({
  tiles,
  className,
}: {
  tiles: StatTile[];
  className?: string;
}) {
  return (
    <section aria-label="Summary" className={cn("@container", className)}>
      <dl className="grid grid-cols-1 gap-3.5 @min-[400px]:grid-cols-2 @min-[880px]:grid-cols-4">
        {tiles.map((tile) => (
          <div
            key={tile.key}
            className="flex flex-col rounded-xl border border-line bg-surface px-[18px] pt-[18px] pb-4 shadow-card"
          >
            <dt className="flex items-start justify-between gap-2.5">
              <span className="text-sm font-semibold text-muted">
                {tile.label}
              </span>
              <span
                aria-hidden
                className={cn(
                  "grid size-[34px] shrink-0 place-items-center rounded-lg",
                  CHIP[tile.key].className,
                )}
              >
                {CHIP[tile.key].icon}
              </span>
            </dt>
            <dd
              className={cn(
                "mt-1.5 text-[27px] leading-tight font-extrabold tracking-[-0.02em]",
                tile.tone === "danger" ? "text-red" : "text-ink",
              )}
            >
              {tile.cents === null ? (
                <span className="text-muted">Not set</span>
              ) : (
                formatSignedCents(tile.cents)
              )}
            </dd>
            <dd className="mt-1 text-[13px] font-medium text-muted wrap-anywhere">
              {tile.cents === null ? (
                <Link
                  href="/paycheck"
                  className="rounded-sm font-semibold text-ink underline underline-offset-2 hover:text-amber-text"
                >
                  {tile.context}
                </Link>
              ) : (
                tile.context
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
