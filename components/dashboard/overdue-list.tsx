import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { DuePayment } from "@/lib/dashboard";
import { formatCents, formatDueDate } from "@/lib/format";
import { providerLabel } from "@/lib/plan-form";
import { cn } from "@/lib/utils";

/** Payments named in the sentence before it ends with "and N more". */
const MAX_NAMED = 3;

const list = new Intl.ListFormat("en-US", {
  style: "long",
  type: "conjunction",
});

/** Joins React nodes the way Intl.ListFormat joins words: "A, B, and C". */
function joinNodes(nodes: ReactNode[]): ReactNode[] {
  let next = 0;
  return list
    .formatToParts(nodes.map((_, i) => String(i)))
    .map((part, i) =>
      part.type === "element" ? (
        <Fragment key={i}>{nodes[next++]}</Fragment>
      ) : (
        <Fragment key={i}>{part.value}</Fragment>
      ),
    );
}

export function OverdueList({
  items,
  totalCents,
  today,
  className,
}: {
  items: DuePayment[];
  totalCents: number;
  today: string;
  className?: string;
}) {
  if (items.length === 0) return null;

  const n = items.length;
  const named = items.slice(0, MAX_NAMED);
  const more = n - named.length;
  const nodes: ReactNode[] = named.map(
    ({ payment, merchant, provider, planId }) => (
      <span key={payment.id} className="tabular-nums">
        <Link
          href={`/plans/view?id=${encodeURIComponent(planId)}`}
          className="font-medium text-overdue-ink underline underline-offset-4"
        >
          {merchant}
        </Link>{" "}
        ({providerLabel(provider)}, {formatCents(payment.amountCents)},{" "}
        {payment.status === "missed"
          ? "marked missed"
          : `due ${formatDueDate(payment.dueDate, today)}`}
        )
      </span>
    ),
  );
  if (more > 0) nodes.push(`${more} more`);

  return (
    <section
      aria-labelledby="overdue"
      className={cn(
        "rounded-2xl border border-overdue-border bg-overdue p-5",
        className,
      )}
    >
      <h2 id="overdue" className="font-display text-3xl leading-tight text-overdue-ink">
        {n} {n === 1 ? "payment needs" : "payments need"} a look
      </h2>
      <p className="mt-2 leading-relaxed text-overdue-ink-2">
        {joinNodes(nodes)} {n === 1 ? "hasn't" : "haven't"} been paid yet.
        {n > 1 && (
          <>
            {" "}
            That&apos;s{" "}
            <span className="font-medium tabular-nums">
              {formatCents(totalCents)}
            </span>{" "}
            in all.
          </>
        )}
      </p>
    </section>
  );
}
