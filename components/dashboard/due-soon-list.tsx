import { DUE_SOON_DAYS, type DuePayment } from "@/lib/dashboard";
import { PaymentListRow } from "./payment-list-row";

export function DueSoonList({
  items,
  today,
  className,
}: {
  items: DuePayment[];
  today: string;
  className?: string;
}) {
  return (
    <section aria-labelledby="due-soon" className={className}>
      <h2 id="due-soon" className="mb-3 font-display text-3xl leading-tight">
        Next {DUE_SOON_DAYS} days
      </h2>
      {items.length === 0 ? (
        <p className="surface px-5 py-4 text-sm text-muted-foreground">
          Nothing due in the next {DUE_SOON_DAYS} days.
        </p>
      ) : (
        <ul className="surface @container divide-y overflow-hidden">
          {items.map((item) => (
            <PaymentListRow key={item.payment.id} item={item} today={today} />
          ))}
        </ul>
      )}
    </section>
  );
}
