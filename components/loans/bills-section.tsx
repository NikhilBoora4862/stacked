"use client";

import { PencilIcon } from "lucide-react";
import { PlusIcon } from "@/components/icons";
import { PresenceList } from "@/components/presence-list";
import { RowButton } from "@/components/row-button";
import { Collapse } from "@/components/collapse";
import { SubscriptionAvatar } from "@/components/subscriptions/subscription-card";
import { Button } from "@/components/ui/button";
import { billCategoryLabel, billsMonthlyCents, nextBillDate, perFrequency, sortBills } from "@/lib/bills";
import { formatCents, formatDueDate } from "@/lib/format";
import type { Bill, ISODate } from "@/lib/types";

/** The bills list: name, next due date, amount, and Edit (which deletes too). */
export function BillsSection({
  bills,
  today,
  onAdd,
  onEdit,
}: {
  bills: Bill[];
  today: ISODate;
  onAdd: () => void;
  onEdit: (bill: Bill) => void;
}) {
  return (
    <section id="bills" aria-labelledby="bills-title" className="surface scroll-mt-24 px-[22px] py-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="bills-title" className="text-[17px] font-bold">
            Bills
          </h2>
          <p className="mt-0.5 text-[13px] text-muted">
            {bills.length === 0
              ? "Rent, electric, insurance: anything due on a schedule."
              : `About ${formatCents(billsMonthlyCents(bills))} a month`}
          </p>
        </div>
        <Button
          variant="outline"
          className="turn-host h-11 shrink-0 gap-1.5 lg:h-[38px]"
          onClick={onAdd}
        >
          <PlusIcon size={15} className="turn" /> Add a bill
        </Button>
      </div>
      {bills.length > 0 && (
        <ul className="mt-3 flex flex-col">
          <PresenceList items={sortBills(bills, today)} keyOf={(b) => b.id}>
            {(b, leaving) => (
              <li className="border-t border-line first:border-t-0">
                <Collapse open={!leaving} speed="medium">
                  <div className="flex items-center gap-3 py-2.5">
                    <SubscriptionAvatar name={b.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{b.name}</p>
                      <p className="text-[13px] text-muted">
                        {billCategoryLabel(b.category)}, due{" "}
                        <span className="whitespace-nowrap">
                          {formatDueDate(nextBillDate(b, today), today)}
                        </span>
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[15px] font-semibold tabular-nums">
                        {formatCents(b.amountCents)}
                      </p>
                      <p className="text-[13px] text-muted">{perFrequency(b.frequency)}</p>
                    </div>
                    <RowButton icon variant="ghost" onClick={() => onEdit(b)}>
                      <PencilIcon aria-hidden strokeWidth={1.8} />
                      <span className="sr-only">Edit {b.name}</span>
                    </RowButton>
                  </div>
                </Collapse>
              </li>
            )}
          </PresenceList>
        </ul>
      )}
    </section>
  );
}
