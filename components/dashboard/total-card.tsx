import type { DashboardData } from "@/lib/dashboard";
import { formatCents, formatDueDate } from "@/lib/format";

export function TotalCard({
  data,
  today,
}: {
  data: DashboardData;
  today: string;
}) {
  const { totalOwedCents, overdueCents, activePlanCount, nextPayment } = data;

  return (
    <section
      aria-labelledby="total-owed"
      className="rounded-xl border bg-card p-5"
    >
      <h2 id="total-owed" className="text-sm text-muted-foreground">
        Total owed
      </h2>
      <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">
        {formatCents(totalOwedCents)}
      </p>
      {overdueCents > 0 && (
        <p className="mt-1 text-sm font-medium text-destructive tabular-nums">
          {formatCents(overdueCents)} overdue
        </p>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-3 border-t pt-4 text-sm">
        <div>
          <dt className="text-muted-foreground">Active plans</dt>
          <dd className="font-medium tabular-nums">{activePlanCount}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Next payment</dt>
          <dd className="font-medium tabular-nums">
            {nextPayment ? (
              <>
                {formatCents(nextPayment.payment.amountCents)} ·{" "}
                {formatDueDate(nextPayment.payment.dueDate, today)}
                <span className="block truncate font-normal text-muted-foreground">
                  {nextPayment.merchant}
                </span>
              </>
            ) : (
              "None"
            )}
          </dd>
        </div>
      </dl>

      {totalOwedCents === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">
          You&apos;re all paid off.
        </p>
      )}
    </section>
  );
}
