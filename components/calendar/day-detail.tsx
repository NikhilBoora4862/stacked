import { format } from "date-fns";
import { PaymentListRow } from "@/components/dashboard/payment-list-row";
import type { CalendarDay, CalendarWeek } from "@/lib/calendar";
import { toDate } from "@/lib/dates";

export function DayDetail({
  day,
  week,
  today,
}: {
  day: CalendarDay;
  week?: CalendarWeek;
  today: string;
}) {
  return (
    <section aria-labelledby="day-detail" className="space-y-3">
      <h2 id="day-detail" className="font-display text-3xl leading-tight">
        {format(toDate(day.date), "EEEE, MMMM d")}
      </h2>
      {week?.stacked && (
        <p className="rounded-2xl border border-stacked-border bg-stacked-surface px-5 py-3 text-sm text-stacked-body tabular-nums">
          <span className="font-semibold text-stacked-heading">A busy week.</span>{" "}
          {week.stacked.label}
        </p>
      )}
      {day.payments.length === 0 ? (
        <p className="surface px-5 py-4 text-sm text-muted-foreground">
          No payments due.
        </p>
      ) : (
        <ul className="surface @container divide-y overflow-hidden">
          {day.payments.map((p) => (
            <PaymentListRow
              key={p.payment.id}
              item={p}
              today={today}
              tone={
                p.tone === "overdue"
                  ? "danger"
                  : p.tone === "paid"
                    ? "paid"
                    : "default"
              }
              showDate={false}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
