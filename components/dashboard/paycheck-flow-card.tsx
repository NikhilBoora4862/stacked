"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { formatCents, formatDueDate } from "@/lib/format";
import {
  FLOW_DESIGN_WIDTH,
  FLOW_MIN_WIDTH,
  flowBar,
  flowCaption,
  flowFit,
  flowLayout,
  flowNodeLabel,
  flowPath,
  flowPaycheckLabel,
  flowShare,
  flowSummary,
  flowTag,
  LOANS_LABEL,
  paycheckFlow,
  PREVIEW_LABEL,
  type FlowBarPart,
  type FlowColor,
  type FlowFocus,
  type FlowNode,
  type FlowLayout,
  LABEL_GUTTER,
  NODE_WIDTH,
  type PaycheckFlow,
} from "@/lib/paycheck-flow";
import type { DueSource } from "@/lib/debts";
import { providerLabel } from "@/lib/plan-form";
import type { Bill, Debt, ISODate, PaySchedule, Payment, Plan } from "@/lib/types";
import { cn } from "@/lib/utils";

/** The CSS variable behind each colour key (see globals.css). */
function colorVar(color: FlowColor): string {
  switch (color) {
    case "income":
      return "var(--flow-income)";
    case "bnpl":
      return "var(--flow-bnpl)";
    case "loans":
      return "var(--flow-loans)";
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
 * (26% in light mode, 32% in dark; --flow-mix), Loans & bills fainter. Never a gradient. The plan
 * being tried on /check is the exception: an amber outline, not filled, so
 * it reads as "not yours yet".
 */
function ribbonFill(color: FlowColor): string {
  if (color === "preview") return "transparent";
  const mix = color === "loans" ? "--flow-mix-loans" : "--flow-mix";
  return `color-mix(in srgb, ${colorVar(color)} var(${mix}), var(--surface))`;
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
 * "Where your next two paychecks go": paychecks → BNPL, loans and bills
 * (which end there), and kept → each provider and everything else, drawn as plain SVG. The SVG is labelled with
 * a one-sentence summary, and a visually hidden table repeats every number.
 * Where that doesn't fit, it's a bar for each paycheck and a list (FlowBars).
 */
export function PaycheckFlowCard({
  items,
  schedule,
  today,
  previewPlanId,
  debts,
  bills,
  className,
}: {
  items: { plan: Plan; payments: Payment[] }[];
  schedule: PaySchedule | null;
  /** Loans, cards and bills: one node, "Loans & bills", when any is due. */
  debts?: Debt[];
  bills?: Bill[];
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
  const flow = paycheckFlow(items, schedule, today, 2, { previewPlanId, debts, bills });
  return <FittedFlow flow={flow} today={today} className={className} />;
}

/** What the card takes from the chart's width: its edges and padding, less the chart's own -mx-2.5. */
const CARD_SIDES = 30;

/**
 * The chart if this card has room for it, the bars if not. Measured, not a
 * breakpoint: the same screen gives the card less room on the landing page,
 * beside the sidebar, or with a scrollbar.
 */
function FittedFlow({
  flow,
  today,
  className,
}: {
  flow: PaycheckFlow;
  today: ISODate;
  className?: string;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>(0);
  const Flow = width - CARD_SIDES >= FLOW_MIN_WIDTH ? FlowChart : FlowBars;
  return (
    <div ref={ref} className={cn("min-w-0", className)}>
      <Flow flow={flow} today={today} />
    </div>
  );
}

/** The bar's and the list's colours, the chart's own. */
const PART_COLOR: Record<FlowBarPart["kind"], FlowColor> = {
  bnpl: "bnpl",
  loans: "loans",
  kept: "income",
  shortfall: "shortfall",
};

/** A line of the phone layout: a coloured dot, a name, an amount. */
function FlowRow({
  color,
  label,
  amount,
  strong = false,
}: {
  color: FlowColor;
  label: string;
  amount: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center gap-2.5 text-sm">
      <span
        aria-hidden
        className={cn(
          "size-2.5 shrink-0 rounded-full",
          color === "preview" && "border-[1.5px] border-amber-text",
        )}
        style={color === "preview" ? undefined : { background: colorVar(color) }}
      />
      <dt className={cn("min-w-0 flex-1", strong ? "font-bold" : "font-medium")}>{label}</dt>
      <dd className="text-muted tabular-nums">{amount}</dd>
    </div>
  );
}

/**
 * The same money where the chart doesn't fit, on a phone or a small tablet:
 * each paycheck as one stacked bar with its amounts, then each provider,
 * each loan and bill, then what's left.
 * Everything shows at once and nothing scrolls sideways. The bars are
 * decoration; the lists say every number.
 */
function FlowBars({ flow, today }: { flow: PaycheckFlow; today: ISODate }) {
  return (
    <section aria-labelledby={HEADING_ID} className="surface px-5 pt-5 pb-[22px]">
      <h2 id={HEADING_ID} className="text-[17px] font-bold">
        Where your next two paychecks go
      </h2>
      <p className="mt-[3px] text-[13px] text-muted">{flowCaption(flow, today)}</p>

      {flow.paychecks.map((check) => {
        const parts = flowBar(check);
        return (
          <div key={check.payDate} className="mt-5">
            <h3 className="flex items-baseline justify-between gap-3 text-sm font-bold">
              {flowPaycheckLabel(check)}
              <span className="font-medium text-muted tabular-nums">
                {formatCents(check.netPayCents)}
              </span>
            </h3>
            <div aria-hidden className="mt-2 flex h-7 gap-0.5 overflow-hidden rounded-md">
              {parts.map((p) => (
                <span
                  key={p.kind}
                  data-flow-part={p.kind}
                  className="min-w-[3px]"
                  style={{ flex: `${p.share} 1 0%`, background: colorVar(PART_COLOR[p.kind]) }}
                />
              ))}
            </div>
            <dl className="mt-2.5 space-y-1.5">
              {parts.map((p) => (
                <FlowRow
                  key={p.kind}
                  color={PART_COLOR[p.kind]}
                  label={p.label}
                  amount={formatCents(p.cents)}
                />
              ))}
            </dl>
          </div>
        );
      })}

      {flow.bnplCents > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="flex items-baseline justify-between gap-3 text-[15px] font-bold">
            Buy Now, Pay Later
            <span className="font-medium text-muted tabular-nums">
              {flowShare(flow, flow.bnplCents)}
            </span>
          </h3>
          <dl className="mt-2.5 space-y-1.5">
            {flow.byProvider.map((p) => (
              <FlowRow
                key={p.provider}
                color={p.provider}
                label={providerLabel(p.provider)}
                amount={formatCents(p.cents)}
              />
            ))}
            {flow.previewCents > 0 && (
              <FlowRow color="preview" label={PREVIEW_LABEL} amount={formatCents(flow.previewCents)} />
            )}
          </dl>
        </div>
      )}

      {flow.loansCents > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="flex items-baseline justify-between gap-3 text-sm font-semibold">
            {LOANS_LABEL}
            <span className="font-medium text-muted tabular-nums">
              {flowShare(flow, flow.loansCents)}
            </span>
          </h3>
          <dl className="mt-2.5 space-y-1.5">
            {flow.loans.map((l) => (
              <FlowRow key={l.id} color="loans" label={l.name} amount={formatCents(l.cents)} />
            ))}
          </dl>
        </div>
      )}

      <dl className="mt-4 border-t border-line pt-4">
        <FlowRow
          color="income"
          label="Left for everything else"
          amount={flowShare(flow, flow.keptCents)}
          strong
        />
      </dl>
    </section>
  );
}

function FlowChart({ flow, today }: { flow: PaycheckFlow; today: ISODate }) {
  // The chart is drawn 1:1 at the card's width: a wider card spreads the
  // columns out, while the height and the 13px labels stay the same. If the
  // card has just become too narrow for it, it can scroll until the bars take
  // over, with stops that never cut a label (flowFit).
  const [regionRef, regionWidth] =
    useElementWidth<HTMLDivElement>(FLOW_DESIGN_WIDTH);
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
    <section aria-labelledby={HEADING_ID} className="surface px-6 pt-[22px] pb-6">
      <h2 id={HEADING_ID} className="text-[17px] font-bold">
        Where your next two paychecks go
      </h2>
      <p className="mt-[3px] text-[13px] text-muted">
        {flowCaption(flow, today)}
      </p>

      {/* The space around its labels reaches 10px into the card's padding. */}
      <div
        ref={regionRef}
        tabIndex={0}
        role="region"
        aria-label="Paycheck flow chart"
        className={cn(
          "-mx-2.5 mt-[22px] overflow-x-auto rounded-md",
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
          {focus && showsLoans(focus, layout) && (
            <LoanBreakdown loans={flow.loans} layout={layout} />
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
              {flow.loansCents > 0 && <th scope="col">Loans and bills</th>}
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
                {flow.loansCents > 0 && <td>{formatCents(c.loansDueCents)}</td>}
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
              {flow.loansCents > 0 && <td>{formatCents(flow.loansCents)}</td>}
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
        {flow.loansCents > 0 && (
          <table>
            <caption>Loans and bills from these checks</caption>
            <thead>
              <tr>
                <th scope="col">Loan or bill</th>
                <th scope="col">Amount</th>
              </tr>
            </thead>
            <tbody>
              {flow.loans.map((l) => (
                <tr key={l.id}>
                  <th scope="row">{l.name}</th>
                  <td>{formatCents(l.cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

/** Picking the Loans & bills node, or a ribbon into it, opens the breakdown. */
function showsLoans(focus: FlowFocus, layout: FlowLayout): boolean {
  return focus.kind === "node"
    ? focus.id === "loans"
    : layout.links.some((l) => l.id === focus.id && l.target === "loans");
}
/** Rows in the breakdown before "and 3 more", so it fits the chart. */
const BREAKDOWN_ROWS = 9;

/**
 * What "Loans & bills" is made of, shown while its node or ribbon is
 * hovered, focused or tapped. It sits just right of the node's label,
 * in the space beside it. Hidden from screen readers: the node's name and the
 * table below say the same.
 */
function LoanBreakdown({ loans, layout }: { loans: DueSource[]; layout: FlowLayout }) {
  const node = layout.nodes.find((n) => n.id === "loans");
  if (!node) return null;
  const shown = loans.slice(0, BREAKDOWN_ROWS);
  const more = loans.length - shown.length;
  // 24px a row and 18px of padding, centred on the node, inside the chart.
  const height = (shown.length + (more > 0 ? 1 : 0)) * 24 + 18;
  const top = Math.max(0, Math.min(layout.height - height, node.y + node.height / 2 - height / 2));
  return (
    <div
      aria-hidden
      data-flow-breakdown
      className="pointer-events-none absolute w-[232px] enter-pop [--enter-duration:var(--motion-fast)] rounded-lg border border-line bg-surface px-3 py-2 text-[13px] shadow-pop"
      style={{ left: node.x + NODE_WIDTH + LABEL_GUTTER + 8, top }}
    >
      {shown.map((l) => (
        <p key={l.id} className="flex h-6 items-center justify-between gap-3">
          <span className="truncate font-medium">{l.name}</span>
          <span className="font-semibold tabular-nums">{formatCents(l.cents)}</span>
        </p>
      ))}
      {more > 0 && <p className="flex h-6 items-center text-muted">and {more} more</p>}
    </div>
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
  const quiet = node.band ? "fill-nav" : "fill-muted";
  // Buy Now, Pay Later is what the chart is about: its name is the largest
  // that fits the band, and Loans & bills, often a bigger amount, is the lighter one.
  const [size, weight] =
    node.kind === "bnpl" ? [13.5, 700] : node.kind === "loans" ? [13, 600] : [13, 700];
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
      {/* The money on its way to the split, and what the label sits on. It
          fades with the ribbons; the text on it doesn't. */}
      {node.band && (
        <rect
          data-flow-band
          x={node.band.x}
          y={node.y}
          width={node.band.width}
          height={node.height}
          className={cn(
            "transition-opacity duration-(--motion-fast) ease-motion",
            dimmed && "opacity-25",
          )}
          style={{ fill: ribbonFill(node.color) }}
        />
      )}
      <rect
        x={node.x - 6}
        y={node.y + node.height / 2 - hitHeight / 2}
        // Loans & bills has no band, so the space its label sits on counts.
        width={node.kind === "loans" ? 6 + NODE_WIDTH + LABEL_GUTTER : 24}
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
          and they already say what a tap on the bar would show. The
          name in ink, the amount in muted, after it or
          on the next line. Off the lit path the name goes to muted, which
          still reads (6:1 or more); text never fades. On a band, muted is
          the stronger grey, for 4.5:1 on the tint in dark mode. */}
      <text
        x={node.labelX}
        y={node.labelY}
        textAnchor={node.anchor}
        className="pointer-events-none"
      >
        <tspan
          fontSize={size}
          fontWeight={weight}
          className={cn(
            "transition-[fill] duration-(--motion-fast) ease-motion",
            dimmed ? quiet : "fill-ink",
          )}
        >
          {node.label}
        </tspan>
        <tspan
          {...(node.lines === 1 ? { dx: 8 } : { x: node.labelX, dy: 17 })}
          fontSize={12.5}
          fontWeight={500}
          className={quiet}
        >
          {node.sublabel}
        </tspan>
      </text>
    </g>
  );
}
