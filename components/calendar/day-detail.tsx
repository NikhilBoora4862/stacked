import { DueItemRow } from "./due-item-row";
import { PaymentListRow } from "@/components/payment-list-row";
import type { CalendarDay, CalendarWeek } from "@/lib/calendar";
import { formatLongDate } from "@/lib/format";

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
      <h2 id="day-detail" className="text-[17px] font-bold">
        {formatLongDate(day.date, today)}
      </h2>
      {week?.stacked && (
        <p className="rounded-lg bg-amber-bg px-5 py-3 text-sm text-ink">
          <span className="font-semibold text-amber-text-strong">Busy week.</span>{" "}
          {week.stacked.label}
        </p>
      )}
      {day.payments.length + day.due.length === 0 ? (
        <p className="surface px-5 py-4 text-sm text-muted">
          No payments due.
        </p>
      ) : (
        <ul className="surface divide-y divide-line overflow-hidden">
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
          {day.due.map((d) => (
            <DueItemRow key={d.id} item={d} />
          ))}
        </ul>
      )}
    </section>
  );
}
