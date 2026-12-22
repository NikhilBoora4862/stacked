import { Tile, TileGrid } from "@/components/dashboard/stat-tiles";
import { CalendarIcon, LoansIcon, RepeatIcon, WalletIcon } from "@/components/icons";
import { Money } from "@/components/money";
import { billsMonthlyCents } from "@/lib/bills";
import { debtTotals, type DebtSummary } from "@/lib/debts";
import { formatDueDate } from "@/lib/format";
import type { Bill, ISODate } from "@/lib/types";
import { loanHref } from "./debt-card";

const CHIP = "bg-surface-2 text-ink dark:bg-active";
/** A six-figure balance fits half a phone. */
const VALUE = "text-[18px] min-[360px]:text-[22px] @min-[480px]:text-[27px]";
const ICON = { size: 18, strokeWidth: 2 };
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Owed, the payments a month, the next one, and bills a month. */
export function StatTilesLoans({
  debts,
  bills,
  today,
}: {
  debts: DebtSummary[];
  bills: Bill[];
  today: ISODate;
}) {
  const t = debtTotals(debts);
  return (
    <TileGrid label="Loans summary" compact>
      <Tile
        href="#debts"
        label="Owed"
        chip={{ className: CHIP, icon: <LoansIcon {...ICON} /> }}
        valueClassName={VALUE}
        context={t.openCount === 0 ? "All paid off" : `${t.openCount} still open`}
      >
        <Money cents={t.owedCents} morph="loans-owed" />
      </Tile>
      <Tile
        href="#debts"
        label="Monthly"
        chip={{ className: CHIP, icon: <RepeatIcon {...ICON} /> }}
        valueClassName={VALUE}
        context="Payments, extra included"
      >
        <Money cents={t.monthlyCents} countUp="loans-monthly" />
      </Tile>
      <Tile
        href={t.next ? loanHref(t.next.summary.debt.id) : "#debts"}
        label="Next due"
        chip={{ className: CHIP, icon: <CalendarIcon {...ICON} /> }}
        valueClassName={VALUE}
        context={
          t.next
            ? `${t.next.summary.debt.name}, ${formatDueDate(t.next.row.date, today)}`
            : "Nothing due"
        }
      >
        <Money cents={t.next?.row.paymentCents ?? 0} countUp="loans-next" />
      </Tile>
      <Tile
        href="#bills"
        label="Bills"
        chip={{ className: CHIP, icon: <WalletIcon {...ICON} /> }}
        valueClassName={VALUE}
        context={bills.length ? `A month, ${plural(bills.length, "bill")}` : "None added"}
      >
        <Money cents={billsMonthlyCents(bills)} countUp="bills-monthly" />
      </Tile>
    </TileGrid>
  );
}
