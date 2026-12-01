import { PaymentListRow } from "@/components/dashboard/payment-list-row";
import type { DuePayment } from "@/lib/dashboard";
import { formatCents, formatPayDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export function DueBeforePayday({
  items,
  totalCents,
  firstPayDate,
  today,
  className,
}: {
  items: DuePayment[];
  totalCents: number;
  firstPayDate: string;
  today: string;
  className?: string;
}) {
  if (items.length === 0) return null;

  return (
    <section
      aria-labelledby="due-before-payday"
      className={cn("space-y-3", className)}
    >
      <div>
        <h2
          id="due-before-payday"
          className="font-display text-2xl leading-tight"
        >
          Due before your next payday:{" "}
          <span className="tabular-nums">{formatCents(totalCents)}</span>
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          These come out of what you have now, before{" "}
          {formatPayDate(firstPayDate, today)}. Unpaid ones roll onto that
          paycheck.
        </p>
      </div>
      <ul className="surface @container divide-y overflow-hidden">
        {items.map((item) => (
          <PaymentListRow key={item.payment.id} item={item} today={today} />
        ))}
      </ul>
    </section>
  );
}
