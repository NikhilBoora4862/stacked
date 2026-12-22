"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { formatCents, formatDueDate } from "@/lib/format";
import {
  FLOW_DESIGN_WIDTH,
  flowCaption,
  flowFit,
  flowLayout,
  flowNodeLabel,
  flowPath,
  flowSummary,
  flowTag,
  paycheckFlow,
  PREVIEW_LABEL,
  type FlowColor,
  type FlowFocus,
  type FlowNode,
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
    case "preview":
      return "var(--amber-text)";
    default:
      return `var(--provider-${color})`;
  }
}

/**
 * Ribbons are solid: the node colour mixed into the card colour
 * (26% in light mode, 32% in dark; --flow-mix). Never a gradient. The plan
 * being tried on /check is the exception: an amber outline, not filled, so
 * it reads as "not yours yet".
 */
function ribbonFill(color: FlowColor): string {
  if (color === "preview") return "transparent";
  return `color-mix(in srgb, ${colorVar(color)} var(--flow-mix), var(--surface))`;
}

/** The outline on the /check plan's ribbon and bar. */
const PREVIEW_STROKE = "stroke-(--amber-text) stroke-[1.5]";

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
  previewPlanId,
  className,
}: {
  items: { plan: Plan; payments: Payment[] }[];
  schedule: PaySchedule | null;
  today: ISODate;
  /**
   * Preview mode (/check): `items` includes a plan that isn't saved, with
   * this id. It gets its own node, "This purchase", and an outlined ribbon.
   */
  previewPlanId?: string;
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
      previewPlanId={previewPlanId}
      className={className}
    />
  );
}

function FlowChart({
  items,
  schedule,
  today,
  previewPlanId,
  className,
}: {
  items: { plan: Plan; payments: Payment[] }[];
  schedule: PaySchedule;
  today: ISODate;
  previewPlanId?: string;
  className?: string;
}) {
  // The chart is drawn 1:1 at the card's width: a wider card spreads the
  // columns out, while the height and the 13px labels stay the same. Under
  // 670px it scrolls, with stops that never cut a label (flowFit).
  const [regionRef, regionWidth] =
    useElementWidth<HTMLDivElement>(FLOW_DESIGN_WIDTH);
  const flow = paycheckFlow(items, schedule, today, 2, { previewPlanId });
  const fit = flowFit(regionWidth);
  const layout = flowLayout(flow, today, fit.width);
  const hasShortfall = flow.shortfallCents > 0;
  // The node or ribbon hovered, focused or tapped: its path through the
  // chart stays lit and the other ribbons dim to 25% (flowPath). A ribbon
  // also shows its exact amount at its end, beside the node it runs to.
  const [focus, setFocus] = useState<FlowFocus | null>(null);
  const path = focus ? flowPath(layout, focus) : null;
  const active =
    focus?.kind === "link" ? layout.links.find((l) => l.id === focus.id) : undefined;
  const tag = active ? flowTag(active, layout.height) : null;
  const dim = (kind: FlowFocus["kind"], id: string) =>
    path !== null && !(kind === "node" ? path.nodes : path.links).has(id);
  const pick = (next: FlowFocus) => () => setFocus(next);
  const unpick = (kind: FlowFocus["kind"], id: string) => () =>
    setFocus((f) => (f?.kind === kind && f.id === id ? null : f));

  // Tapping or clicking anywhere that isn't a node or ribbon clears it.
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!focus) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest?.("[data-flow-item]") || !svgRef.current?.contains(target)) {
        setFocus(null);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [focus]);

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

      {/* Scrolls sideways inside the card below 670px (phones). */}
      <div
        ref={regionRef}
        tabIndex={0}
        role="region"
        aria-label="Paycheck flow chart"
        className={cn(
          "mt-[22px] overflow-x-auto rounded-md",
          fit.stops.length > 0 && "snap-x snap-mandatory",
        )}
      >
        <div className="relative" style={{ width: layout.width }}>
          {fit.stops.map((x) => (
            <span
              key={x}
              aria-hidden
              className="pointer-events-none absolute top-0 h-px snap-start"
              style={{ left: x, width: regionWidth }}
            />
          ))}
          {/* A group: each ribbon and each node is its own focusable image
              with its name and amount, so arrowing or tabbing through the
              chart reads every number. The tables below repeat them. */}
          <svg
            ref={svgRef}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            width={layout.width}
            height={layout.height}
            role="group"
            aria-label={flowSummary(flow, today)}
            className="block"
            // A mouse leaving the chart clears it; a finger lifting doesn't
            // (touch pointers "leave" on every tap).
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setFocus(null);
            }}
          >
            {layout.links.map((link) => (
              <path
                key={link.id}
                data-flow-item
                // Hover picks it and dims the rest (onPointerEnter), in script.
                data-hover="js"
                d={link.d}
                tabIndex={0}
                role="img"
                aria-label={link.label}
                onPointerEnter={pick({ kind: "link", id: link.id })}
                onClick={pick({ kind: "link", id: link.id })}
                onFocus={pick({ kind: "link", id: link.id })}
                onBlur={unpick("link", link.id)}
                className={cn(
                  "cursor-default outline-none transition-[opacity,stroke] duration-(--motion-fast) ease-motion",
                  link.color === "preview"
                    ? cn(PREVIEW_STROKE, "focus-visible:stroke-3")
                    : "stroke-transparent stroke-2 focus-visible:stroke-(--amber-text)",
                  dim("link", link.id) && "opacity-25",
                )}
                style={{ fill: ribbonFill(link.color) }}
              />
            ))}
            {layout.nodes.map((node) => (
              <FlowNodeMark
                key={node.id}
                node={node}
                dimmed={dim("node", node.id)}
                onPick={pick({ kind: "node", id: node.id })}
                onUnpick={unpick("node", node.id)}
              />
            ))}
          </svg>
          {active && tag && (
            <span
              key={active.id}
              aria-hidden
              data-flow-tag
              className="pointer-events-none absolute -translate-y-1/2 enter-pop [--enter-duration:var(--motion-fast)] rounded-md bg-hero px-1.5 py-1 text-xs font-bold whitespace-nowrap text-hero-ink shadow-sm"
              style={{ right: layout.width - tag.right, top: tag.y }}
            >
              {formatCents(active.cents)}
            </span>
          )}
        </div>
      </div>

      {/* The numbers again, for screen readers. In one clipped box: an
          sr-only table can still lay out wider than its 1px and push a
          narrow page sideways. */}
      <div className="sr-only">
        <table>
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
        {(flow.byProvider.length > 0 || flow.previewCents > 0) && (
          <table>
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
              {flow.previewCents > 0 && (
                <tr>
                  <th scope="row">{PREVIEW_LABEL}</th>
                  <td>{formatCents(flow.previewCents)}</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

/**
 * A node: its bar and label, one focusable image ("Afterpay, $105.00").
 * The hit area is a little wider than the 12px bar, and the label counts too.
 */
function FlowNodeMark({
  node,
  dimmed,
  onPick,
  onUnpick,
}: {
  node: FlowNode;
  dimmed: boolean;
  onPick: () => void;
  onUnpick: () => void;
}) {
  const hitHeight = Math.max(node.height, 24);
  return (
    <g
      data-flow-item
      data-hover="js"
      tabIndex={0}
      role="img"
      aria-label={flowNodeLabel(node)}
      onPointerEnter={onPick}
      onClick={onPick}
      onFocus={onPick}
      onBlur={onUnpick}
      className="group/node cursor-default outline-none"
    >
      <rect
        x={node.x - 6}
        y={node.y + node.height / 2 - hitHeight / 2}
        width={24}
        height={hitHeight}
        className="fill-transparent"
      />
      <rect
        x={node.x}
        y={node.y}
        width={12}
        height={node.height}
        rx={2}
        className={
          node.color === "preview"
            ? cn(PREVIEW_STROKE, "group-focus-visible/node:stroke-3")
            : "stroke-transparent stroke-2 group-focus-visible/node:stroke-(--amber-text)"
        }
        style={{ fill: node.color === "preview" ? "transparent" : colorVar(node.color) }}
      />
      {node.leader && (
        <path d={node.leader} className="pointer-events-none fill-none stroke-muted" strokeWidth={1} />
      )}
      {/* The label is plain text, not a tap target: a tap on it does
          nothing. Labels sit about 21px apart, too close for 44px targets,
          and they already say what a tap on the bar would show. One style
          in every column: the name in ink, the amount in muted, after it or
          on the next line. Off the lit path the name goes to muted, which
          still reads (6:1 or more); text never fades. */}
      <text
        x={node.labelX}
        y={node.labelY}
        textAnchor={node.anchor}
        className="pointer-events-none"
      >
        <tspan
          fontSize={13}
          fontWeight={700}
          className={cn(
            "transition-[fill] duration-(--motion-fast) ease-motion",
            dimmed ? "fill-muted" : "fill-ink",
          )}
        >
          {node.label}
        </tspan>
        <tspan
          {...(node.lines === 1 ? { dx: 8 } : { x: node.labelX, dy: 17 })}
          fontSize={12.5}
          fontWeight={500}
          className="fill-muted"
        >
          {node.sublabel}
        </tspan>
      </text>
    </g>
  );
}
