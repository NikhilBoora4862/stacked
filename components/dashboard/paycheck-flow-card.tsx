"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { formatCents, formatDueDate } from "@/lib/format";
import {
  FLOW_DESIGN_WIDTH,
  flowCaption,
  flowLayout,
  flowSummary,
  paycheckFlow,
  type FlowColor,
} from "@/lib/paycheck-flow";
import { providerLabel } from "@/lib/plan-form";
import type { ISODate, PaySchedule, Payment, Plan } from "@/lib/types";
import { cn } from "@/lib/utils";

/** The CSS variable behind each colour key (see globals.css). */
function colorVar(color: FlowColor): string {
  switch (color) {
    case "income":
      return "var(--flow-income)";
    case "bnpl":
      return "var(--flow-bnpl)";
    case "shortfall":
      return "var(--red)";
    default:
      return `var(--provider-${color})`;
  }
}

/**
 * Ribbons are solid: the node colour mixed into the card colour
 * (26% in light mode, 32% in dark; --flow-mix). Never a gradient.
 */
function ribbonFill(color: FlowColor): string {
  return `color-mix(in srgb, ${colorVar(color)} var(--flow-mix), var(--surface))`;
}

const HEADING_ID = "paycheck-flow";

/**
 * The width of the element `ref` points at, kept current with a
 * ResizeObserver. `fallback` until the first measurement.
 */
function useElementWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.floor(entry.contentRect.width)),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * "Where your next two paychecks go": paychecks → BNPL and kept → each
 * provider and everything else, drawn as plain SVG. The SVG is labelled with
 * a one-sentence summary, and a visually hidden table repeats every number.
 */
export function PaycheckFlowCard({
  items,
  schedule,
  today,
  className,
}: {
  items: { plan: Plan; payments: Payment[] }[];
  schedule: PaySchedule | null;
  today: ISODate;
  className?: string;
}) {
  if (!schedule) {
    return (
      <section
        aria-labelledby={HEADING_ID}
        className={cn("surface px-6 pt-[22px] pb-6", className)}
      >
        <h2 id={HEADING_ID} className="text-[17px] font-bold">
          Where your next two paychecks go
        </h2>
        <p className="mt-[3px] max-w-prose text-[13px] text-muted">
          Add your pay schedule to see how much of each check goes to Buy Now,
          Pay Later, and how much is left for you.
        </p>
        <Link
          href="/paycheck"
          className={cn(buttonVariants({ variant: "outline" }), "mt-4")}
        >
          Add your pay schedule
        </Link>
      </section>
    );
  }
  return (
    <FlowChart
      items={items}
      schedule={schedule}
      today={today}
      className={className}
    />
  );
}

function FlowChart({
  items,
  schedule,
  today,
  className,
}: {
  items: { plan: Plan; payments: Payment[] }[];
  schedule: PaySchedule;
  today: ISODate;
  className?: string;
}) {
  // The chart is drawn 1:1 at the card's width (never narrower than 760px):
  // a wider card spreads the columns out, while the height and the 13px
  // labels stay the same.
  const [regionRef, regionWidth] =
    useElementWidth<HTMLDivElement>(FLOW_DESIGN_WIDTH);
  const flow = paycheckFlow(items, schedule, today, 2);
  const layout = flowLayout(flow, today, regionWidth);
  const hasShortfall = flow.shortfallCents > 0;
  // The ribbon being hovered or focused: the others dim and its exact
  // amount shows in the middle of it.
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = layout.links.find((l) => l.id === activeId);

  return (
    <section
      aria-labelledby={HEADING_ID}
      className={cn("surface px-6 pt-[22px] pb-6", className)}
    >
      <h2 id={HEADING_ID} className="text-[17px] font-bold">
        Where your next two paychecks go
      </h2>
      <p className="mt-[3px] text-[13px] text-muted">
        {flowCaption(flow, today)}
      </p>

      {/* Scrolls sideways inside the card below 760px, like the design. */}
      <div
        ref={regionRef}
        tabIndex={0}
        role="region"
        aria-label="Paycheck flow chart"
        className="mt-[22px] overflow-x-auto rounded-md"
      >
        <div className="relative min-w-[760px]">
          {/* A group: each ribbon is its own focusable image with its name
              and amount. Node labels are hidden from screen readers since the
              ribbons and the tables below say the same. */}
          <svg
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            width={layout.width}
            height={layout.height}
            role="group"
            aria-label={flowSummary(flow, today)}
            className="block"
            onPointerLeave={() => setActiveId(null)}
          >
            {layout.links.map((link) => (
              <path
                key={link.id}
                d={link.d}
                tabIndex={0}
                role="img"
                aria-label={link.label}
                onPointerEnter={() => setActiveId(link.id)}
                onFocus={() => setActiveId(link.id)}
                onBlur={() => setActiveId((id) => (id === link.id ? null : id))}
                className={cn(
                  "cursor-default stroke-transparent stroke-2 outline-none transition-[opacity,stroke] duration-(--motion-fast) ease-motion focus-visible:stroke-(--amber-text)",
                  active && active.id !== link.id && "opacity-35",
                )}
                style={{ fill: ribbonFill(link.color) }}
              />
            ))}
            <g aria-hidden>
              {layout.nodes.map((node) => (
                <rect
                  key={node.id}
                  x={node.x}
                  y={node.y}
                  width={12}
                  height={node.height}
                  rx={2}
                  style={{ fill: colorVar(node.color) }}
                />
              ))}
              {layout.nodes.map((node) =>
                node.lines === 1 ? (
                  <g key={`${node.id}-label`}>
                    {node.leader && (
                      <path
                        d={node.leader}
                        className="fill-none stroke-muted"
                        strokeWidth={1}
                      />
                    )}
                    <text
                      x={node.labelX}
                      y={node.labelY}
                      textAnchor={node.anchor}
                      fontSize={13}
                      fontWeight={700}
                      className="fill-ink"
                    >
                      {node.label}
                      <tspan dx={8} fontWeight={500} className="fill-muted">
                        {node.sublabel}
                      </tspan>
                    </text>
                  </g>
                ) : (
                  <g key={`${node.id}-label`}>
                    {node.leader && (
                      <path
                        d={node.leader}
                        className="fill-none stroke-muted"
                        strokeWidth={1}
                      />
                    )}
                    <text
                      x={node.labelX}
                      y={node.labelY}
                      textAnchor={node.anchor}
                      fontSize={13}
                      fontWeight={700}
                      className="fill-ink"
                    >
                      {node.label}
                    </text>
                    <text
                      x={node.labelX}
                      y={node.labelY + 17}
                      textAnchor={node.anchor}
                      fontSize={12.5}
                      fontWeight={500}
                      className="fill-muted"
                    >
                      {node.sublabel}
                    </text>
                  </g>
                ),
              )}
            </g>
          </svg>
          {active && (
            <span
              aria-hidden
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 animate-[pop-in_var(--motion-fast)_var(--motion-ease)_both] rounded-md bg-hero px-2 py-1 text-xs font-bold whitespace-nowrap text-hero-ink shadow-sm"
              style={{ left: active.midX, top: active.midY }}
            >
              {formatCents(active.cents)}
            </span>
          )}
        </div>
      </div>

      <table className="sr-only">
        <caption>Your next two paychecks, {flowCaption(flow, today)}</caption>
        <thead>
          <tr>
            <th scope="col">Paycheck</th>
            <th scope="col">Take-home pay</th>
            <th scope="col">Buy Now, Pay Later</th>
            <th scope="col">Left for you</th>
            {hasShortfall && <th scope="col">More than the check</th>}
          </tr>
        </thead>
        <tbody>
          {flow.paychecks.map((c) => (
            <tr key={c.payDate}>
              <th scope="row">{formatDueDate(c.payDate, today)}</th>
              <td>{formatCents(c.netPayCents)}</td>
              <td>{formatCents(c.committedCents)}</td>
              <td>{formatCents(c.keptCents)}</td>
              {hasShortfall && <td>{formatCents(c.shortfallCents)}</td>}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td>{formatCents(flow.payCents)}</td>
            <td>{formatCents(flow.bnplCents)}</td>
            <td>{formatCents(flow.keptCents)}</td>
            {hasShortfall && <td>{formatCents(flow.shortfallCents)}</td>}
          </tr>
        </tfoot>
      </table>
      {flow.byProvider.length > 0 && (
        <table className="sr-only">
          <caption>Buy Now, Pay Later from these checks, by provider</caption>
          <thead>
            <tr>
              <th scope="col">Provider</th>
              <th scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            {flow.byProvider.map((p) => (
              <tr key={p.provider}>
                <th scope="row">{providerLabel(p.provider)}</th>
                <td>{formatCents(p.cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
