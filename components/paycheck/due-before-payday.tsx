import { PaymentListRow } from "@/components/dashboard/payment-list-row";
import type { DuePayment } from "@/lib/dashboard";
import { formatCents, formatPayDate } from "@/lib/format";

export function DueBeforePayday({
  items,
  totalCents,
  firstPayDate,
  today,
}: {
  items: DuePayment[];
  totalCents: number;
  firstPayDate: string;
  today: string;
}) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="due-before-payday" className="space-y-2">
      <div>
        <h2 id="due-before-payday" className="font-semibold">
          Due before your next payday:{" "}
          <span className="tabular-nums">{formatCents(totalCents)}</span>
        </h2>
        <p className="text-sm text-muted-foreground">
          These come out of what you have now, before{" "}
          {formatPayDate(firstPayDate, today)}. Unpaid ones roll onto that
          paycheck.
        </p>
      </div>
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {items.map((item) => (
          <PaymentListRow key={item.payment.id} item={item} today={today} />
        ))}
      </ul>
    </section>
  );
}
