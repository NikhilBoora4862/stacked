import { TriangleAlertIcon } from "lucide-react";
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
    <section aria-labelledby="day-detail" className="space-y-2">
      <h2 id="day-detail" className="font-semibold">
        {format(toDate(day.date), "EEEE, MMMM d")}
      </h2>
      {week?.stacked && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          <TriangleAlertIcon
            aria-hidden
            className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
          />
          <span className="tabular-nums">
            Stacked week. {week.stacked.label}
          </span>
        </p>
      )}
      {day.payments.length === 0 ? (
        <p className="rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground">
          No payments due.
        </p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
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
