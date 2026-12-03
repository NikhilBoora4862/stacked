import Link from "next/link";
import { PlanLink } from "@/components/plan-link";
import { PlanRing } from "@/components/plan-ring";
import { progressText, type PlanProgress } from "@/lib/coming-up";
import { formatCents } from "@/lib/format";
import { RING_GRID_CLASSES, ringGridStyle } from "@/lib/ring-grid";
import { cn } from "@/lib/utils";
import { planHref } from "./coming-up-card";

/**
 * Desktop "Your plans": a progress ring per active plan, most owed first.
 * One row when they all fit, otherwise balanced rows (see lib/ring-grid).
 */
export function PlansRingsCard({
  plans,
  className,
}: {
  plans: PlanProgress[];
  className?: string;
}) {
  return (
    <section
      aria-labelledby="your-plans"
      className={cn("surface @container px-[22px] py-5", className)}
    >
      <div className="flex items-baseline justify-between">
        <h2 id="your-plans" className="text-[17px] font-bold">
          Your plans
        </h2>
        <Link
          href="/plans"
          className="link-draw rounded-sm text-[13px] font-semibold text-muted hover:text-amber-text"
        >
          Manage<span className="sr-only"> plans</span>
        </Link>
      </div>
      {plans.length === 0 ? (
        <p className="mt-3.5 text-sm text-muted">Every plan is paid off.</p>
      ) : (
        <ul
          className={cn("mt-[18px] grid gap-x-2.5 gap-y-[18px]", RING_GRID_CLASSES)}
          style={ringGridStyle(plans.length)}
        >
          {plans.map((p) => (
            <li key={p.planId}>
              <PlanLink
                href={planHref(p.planId)}
                className="group lift flex flex-col items-center rounded-lg text-center"
              >
                <PlanRing
                  merchant={p.merchant}
                  provider={p.provider}
                  paidCount={p.paidCount}
                  count={p.count}
                  late={p.lateCount > 0}
                  variant="card"
                  morph="source"
                />
                <span className="mt-2 w-full text-sm font-semibold wrap-anywhere transition-colors duration-(--motion-fast) ease-motion group-hover:text-amber-text">
                  {p.merchant}
                </span>
                <span className="text-xs text-muted">{progressText(p)}</span>
                {p.paidCount < p.count && (
                  <span className="text-xs text-muted">
                    <span data-morph="amount" className="inline-block">
                      {formatCents(p.leftCents)}
                    </span>{" "}
                    left
                  </span>
                )}
              </PlanLink>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
