import type { DuePayment } from "@/lib/dashboard";
import { PaymentListRow } from "./payment-list-row";

export function OverdueList({
  items,
  today,
}: {
  items: DuePayment[];
  today: string;
}) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="overdue">
      <h2 id="overdue" className="mb-2 font-semibold text-destructive">
        Overdue
      </h2>
      <ul className="divide-y overflow-hidden rounded-xl border border-destructive/30 bg-card">
        {items.map((item) => (
          <PaymentListRow
            key={item.payment.id}
            item={item}
            today={today}
            tone="danger"
          />
        ))}
      </ul>
    </section>
  );
}
