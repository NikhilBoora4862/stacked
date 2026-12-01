import { PROVIDER_BG } from "@/components/provider-colors";
import type { DashboardData, ProviderOwed } from "@/lib/dashboard";
import { formatCents, formatDueDate } from "@/lib/format";
import { providerLabel } from "@/lib/plan-form";
import { cn } from "@/lib/utils";

export function TotalCard({
  data,
  owed,
  today,
  className,
}: {
  data: DashboardData;
  owed: ProviderOwed[];
  today: string;
  className?: string;
}) {
  const { totalOwedCents, activePlanCount, nextPayment } = data;

  /*
   * Phone: label, total, bar, legend, then the stats line. Tablet and up: the
   * stats move up beside the total (grid placement, same DOM order), and the
   * bar and legend run the full width.
   */
  return (
    <section
      aria-labelledby="total-owed"
      className={cn(
        "surface flex flex-col p-5 md:grid md:grid-cols-[1fr_auto] md:items-end md:gap-x-8 md:p-6 lg:p-8",
        className,
      )}
    >
      <div>
        <h2 id="total-owed" className="text-sm text-muted-foreground">
          Everything you owe
        </h2>
        <p className="mt-1 font-display text-6xl leading-none tracking-tight tabular-nums lg:text-7xl">
          {formatCents(totalOwedCents)}
        </p>
      </div>

      {owed.length > 0 && (
        <>
          {/* Decorative: the legend below has the same numbers as text. */}
          <div
            aria-hidden
            className="mt-5 flex h-3 gap-0.5 md:col-span-2 md:mt-6 lg:h-4"
          >
            {owed.map((p) => (
              <span
                key={p.provider}
                className={cn(
                  "h-full min-w-1.5 rounded-full",
                  PROVIDER_BG[p.provider],
                )}
                style={{ flex: `${p.percent} 1 0%` }}
              />
            ))}
          </div>
          <ul
            aria-label="Owed by provider"
            className="mt-4 flex flex-wrap gap-x-6 gap-y-3 md:col-span-2 md:gap-x-10"
          >
            {owed.map((p) => (
              <li key={p.provider} className="min-w-0">
                {/* nowrap: "PayPal Pay in 4" must not break before the 4. */}
                <span className="flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
                  <span
                    aria-hidden
                    className={cn(
                      "size-2 shrink-0 rounded-full",
                      PROVIDER_BG[p.provider],
                    )}
                  />
                  {providerLabel(p.provider)}
                </span>
                <span className="mt-0.5 block text-sm font-medium tabular-nums md:text-base">
                  {formatCents(p.cents)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="mt-4 border-t pt-4 text-sm text-muted-foreground tabular-nums md:col-start-2 md:row-start-1 md:mt-0 md:max-w-64 md:border-0 md:pt-0 md:text-right">
        {totalOwedCents === 0 ? (
          "You're all paid off."
        ) : (
          <>
            Across {activePlanCount}{" "}
            {activePlanCount === 1 ? "active plan" : "active plans"}
            {nextPayment && (
              <>
                {" "}
                · next payment {formatCents(nextPayment.payment.amountCents)}{" "}
                on {formatDueDate(nextPayment.payment.dueDate, today)}
              </>
            )}
          </>
        )}
      </p>
    </section>
  );
}
