import { DUE_SOON_DAYS, type DuePayment } from "@/lib/dashboard";
import { PaymentListRow } from "./payment-list-row";

export function DueSoonList({
  items,
  today,
}: {
  items: DuePayment[];
  today: string;
}) {
  return (
    <section aria-labelledby="due-soon">
      <h2 id="due-soon" className="mb-2 font-semibold">
        Due in the next {DUE_SOON_DAYS} days
      </h2>
      {items.length === 0 ? (
        <p className="rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground">
          Nothing due in the next {DUE_SOON_DAYS} days.
        </p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {items.map((item) => (
            <PaymentListRow key={item.payment.id} item={item} today={today} />
          ))}
        </ul>
      )}
    </section>
  );
}
