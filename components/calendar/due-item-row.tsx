import Link from "next/link";
import { loanHref } from "@/components/loans/debt-card";
import { SubscriptionAvatar } from "@/components/subscriptions/subscription-card";
import type { DueItem } from "@/lib/debts";
import { formatCents } from "@/lib/format";
import { cn } from "@/lib/utils";

const KIND = { loan: "Loan payment", card: "Card payment", bill: "Bill" };

/** A loan payment, card payment or bill on a calendar day; opens where it's kept. */
export function DueItemRow({ item, compact = false }: { item: DueItem; compact?: boolean }) {
  return (
    <li>
      <Link
        href={item.kind === "bill" ? "/loans#bills" : loanHref(item.sourceId)}
        className={cn(
          "flex items-center transition-colors hover:bg-surface-2/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
          compact ? "min-h-11 gap-2.5 rounded-lg px-2.5 py-2" : "min-h-16 gap-3 px-5 py-3",
        )}
      >
        <SubscriptionAvatar name={item.name} className={compact ? "size-8 text-xs" : undefined} />
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate font-semibold", compact ? "text-sm" : "text-[15px]")}>
            {item.name}
          </span>
          <span className={cn("block text-muted", compact ? "text-xs" : "text-[13px]")}>
            {KIND[item.kind]}
          </span>
        </span>
        <span className={cn("shrink-0 font-semibold tabular-nums", compact ? "text-sm" : "text-[15px]")}>
          {formatCents(item.amountCents)}
        </span>
      </Link>
    </li>
  );
}
