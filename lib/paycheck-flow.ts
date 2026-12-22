import { format } from "date-fns";
import { addDaysISO, compareISO, toDate } from "./dates";
import { dueItems, type DueItem } from "./debts";
import {
  formatCents,
  formatDateRange,
  formatDueDate,
  formatPercent,
} from "./format";
import { PROVIDERS, providerLabel } from "./plan-form";
import { paycheckCommitment } from "./schedule";
import type { Bill, Debt, ISODate, PaySchedule, Payment, Plan, Provider } from "./types";

/*
 * "Where your next paychecks go": the next `count` checks split into
 * Buy Now, Pay Later and what's left, and BNPL split by provider. Pure.
 * Each check's BNPL comes from paycheckCommitment, so overdue payments count
 * against the first check and payments due before the first payday are left
 * out, exactly as on the Paycheck page. Loan payments, card payments and
 * bills due in a check's window come after BNPL, as one amount.
 */

export interface FlowPaycheck {
  payDate: ISODate;
  netPayCents: number;
  /** BNPL due in this check's window (overdue included on the first). */
  committedCents: number;
  /** The part of committedCents this check can cover. */
  bnplCents: number;
  /** Loans and bills due in this check's window. */
  loansDueCents: number;
  /** The part of loansDueCents this check can cover after BNPL. */
  loansCents: number;
  /** What's left of the check after BNPL, loans and bills. Never negative. */
  keptCents: number;
  /** BNPL, loans and bills beyond this check's pay. */
  shortfallCents: number;
  overdueCents: number;
}

/** One loan, card or bill, and what it takes from these checks. */
export interface FlowLoan {
  id: string;
  name: string;
  kind: DueItem["kind"];
  cents: number;
}

export interface PaycheckFlow {
  paychecks: FlowPaycheck[];
  /** All the checks' pay. */
  payCents: number;
  /** All BNPL due against the checks, shortfall included. */
  bnplCents: number;
  /** All loans and bills due against the checks, shortfall included. */
  loansCents: number;
  keptCents: number;
  /** What the checks can't cover. payCents + shortfallCents = bnplCents + loansCents + keptCents. */
  shortfallCents: number;
  /** BNPL by provider, largest first; ties in PROVIDERS order. */
  byProvider: { provider: Provider; cents: number }[];
  /** Loans and bills one by one, largest first. */
  loans: FlowLoan[];
  /**
   * A plan being tried out on /check (`previewPlanId`): its share of the
   * BNPL, kept out of byProvider so the chart can draw it on its own.
   */
  previewCents: number;
  /** The first payday. */
  startDate: ISODate;
  /** The day before the payday after the last check. */
  endDate: ISODate;
  includesOverdue: boolean;
}

export function paycheckFlow(
  items: { plan: Plan; payments: Payment[] }[],
  schedule: PaySchedule,
  today: ISODate,
  count = 2,
  {
    previewPlanId,
    debts = [],
    bills = [],
  }: { previewPlanId?: string; debts?: Debt[]; bills?: Bill[] } = {},
): PaycheckFlow {
  const all = items.flatMap((i) => i.payments);
  const commitments = paycheckCommitment(all, schedule, today, count);
  const first = commitments[0];
  const last = commitments[commitments.length - 1];

  const due = dueItems(debts, bills, first.payDate, addDaysISO(last.nextPayDate, -1));
  const loans = new Map<string, FlowLoan>();
  for (const d of due) {
    const id = `${d.kind}-${d.sourceId}`;
    const cents = (loans.get(id)?.cents ?? 0) + d.amountCents;
    loans.set(id, { id, name: d.name, kind: d.kind, cents });
  }

  const paychecks = commitments.map((c): FlowPaycheck => {
    const net = schedule.netPayCents;
    const bnplCents = Math.min(c.committedCents, net);
    const loansDueCents = due
      .filter((d) => d.date >= c.payDate && d.date < c.nextPayDate)
      .reduce((s, d) => s + d.amountCents, 0);
    const loansCents = Math.min(loansDueCents, net - bnplCents);
    return {
      payDate: c.payDate,
      netPayCents: net,
      committedCents: c.committedCents,
      bnplCents,
      loansDueCents,
      loansCents,
      keptCents: net - bnplCents - loansCents,
      shortfallCents: c.committedCents - bnplCents + loansDueCents - loansCents,
      overdueCents: c.overdueCents,
    };
  });

  // The same payments paycheckCommitment counted: overdue, plus everything
  // due inside the checks' windows.
  const providerOf = new Map(items.map(({ plan }) => [plan.id, plan.provider]));
  const counted = all.filter(
    (p) =>
      p.status !== "paid" &&
      (compareISO(p.dueDate, today) < 0 ||
        (p.dueDate >= first.payDate && p.dueDate < last.nextPayDate)),
  );
  const byProvider = PROVIDERS.map(({ value: provider }) => ({
    provider,
    cents: counted
      .filter(
        (p) => p.planId !== previewPlanId && providerOf.get(p.planId) === provider,
      )
      .reduce((s, p) => s + p.amountCents, 0),
  }))
    .filter((p) => p.cents > 0)
    .sort((a, b) => b.cents - a.cents);

  const sum = (key: keyof FlowPaycheck) =>
    paychecks.reduce((s, c) => s + (c[key] as number), 0);

  return {
    paychecks,
    payCents: sum("netPayCents"),
    bnplCents: sum("committedCents"),
    loansCents: sum("loansDueCents"),
    keptCents: sum("keptCents"),
    shortfallCents: sum("shortfallCents"),
    byProvider,
    loans: [...loans.values()].sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name)),
    previewCents: counted
      .filter((p) => previewPlanId !== undefined && p.planId === previewPlanId)
      .reduce((s, p) => s + p.amountCents, 0),
    startDate: first.payDate,
    endDate: addDaysISO(last.nextPayDate, -1),
    includesOverdue: first.overdueCents > 0,
  };
}

const listFormat = new Intl.ListFormat("en-US", {
  style: "long",
  type: "conjunction",
});

/** "First condo $715.83, Honda Civic $195.90". */
export function loanList(loans: FlowLoan[]): string {
  return loans.map((l) => `${l.name} ${formatCents(l.cents)}`).join(", ");
}

/** One sentence with every number in the chart, for its aria-label. */
export function flowSummary(flow: PaycheckFlow, today: ISODate): string {
  const n = flow.paychecks.length;
  const dates = listFormat.format(
    flow.paychecks.map((c) => formatDueDate(c.payDate, today)),
  );
  const head = `Where your ${dates} ${n === 1 ? "paycheck goes" : "paychecks go"}`;
  if (flow.bnplCents === 0 && flow.loansCents === 0) {
    return `${head}: nothing to Buy Now, Pay Later, so all ${formatCents(flow.payCents)} is left for you.`;
  }
  const providers = [
    ...flow.byProvider.map(
      (p) => `${providerLabel(p.provider)} ${formatCents(p.cents)}`,
    ),
    ...(flow.previewCents > 0
      ? [`${PREVIEW_LABEL.toLowerCase()} ${formatCents(flow.previewCents)}`]
      : []),
  ].join(", ");
  const parts = [
    flow.bnplCents > 0
      ? `${formatCents(flow.bnplCents)} to Buy Now, Pay Later (${providers})`
      : "nothing to Buy Now, Pay Later",
    ...(flow.loansCents > 0
      ? [`${formatCents(flow.loansCents)} to loans and bills (${loanList(flow.loans)})`]
      : []),
    `${formatCents(flow.keptCents)} left for you`,
  ];
  let sentence = `${head}: ${listFormat.format(parts)}.`;
  if (flow.shortfallCents > 0) {
    sentence += ` That's ${formatCents(flow.shortfallCents)} more than ${
      n === 1 ? "this check" : "these checks"
    }.`;
  }
  return sentence;
}

/** "Dec 4 – Dec 31, 2026, overdue payments included". */
export function flowCaption(flow: PaycheckFlow, today: ISODate): string {
  const range = formatDateRange(flow.startDate, flow.endDate, today, {
    alwaysYear: true,
  });
  return flow.includesOverdue ? `${range}, overdue payments included` : range;
}

// ---------------------------------------------------------------------------
// Layout: pure geometry for the SVG, in the design's units.
// ---------------------------------------------------------------------------

/**
 * Widths: the design's, and the narrowest the chart is drawn at (what a
 * 768px screen's card has room for; below it, the card scrolls sideways).
 */
export const FLOW_DESIGN_WIDTH = 905;
export const FLOW_MIN_WIDTH = 670;
/** Room left of column 1 and right of column 3 for labels: fixed at any width. */
const LEFT_ROOM = 130;
const RIGHT_ROOM = 202;
export const NODE_WIDTH = 12;
/**
 * The straight band right of column 2, in its node's tint, that its label
 * sits on. The money splits into the next ribbons where the band ends, so a
 * label never crosses a split and no ribbon starts in empty space.
 */
export const LABEL_GUTTER = 143;
const VALUE_HEIGHT = 400;
/** Gaps between nodes: columns 1 and 2, between providers, before "everything else". */
const GAP = 16;
const PROVIDER_GAP = 9;
const KEPT_OUT_GAP = 17;
const MIN_NODE_HEIGHT = 3;
/** Labels sit 12px left of column 1, 16px right of column 2, 18px right of column 3. */
const LABEL_OFFSET = [12, 16, 18] as const;
/** Vertical room a label needs: one line (name and amount) or two. */
const ONE_LINE = 21;
const TWO_LINES = 38;
/** A column 2 node shorter than this has its label above it, not beside it. */
const SHORT_NODE = 36;
/** Room for a label above its node, and the space kept clear over that. */
const LABEL_ABOVE = 40;
const ABOVE_GAP = 8;

export type FlowNodeKind =
  | "paycheck"
  | "shortfall"
  | "bnpl"
  | "loans"
  | "loans-out"
  | "kept"
  | "provider"
  | "preview"
  | "kept-out";

/**
 * What a node or ribbon is coloured by; the component maps these to tokens.
 * "preview" (the plan being tried on /check) is drawn as an amber outline,
 * not filled.
 */
export type FlowColor = "income" | "bnpl" | "loans" | "shortfall" | "preview" | Provider;

/** The /check plan's name in the chart. */
export const PREVIEW_LABEL = "This purchase";
/** Loan payments, card payments and bills, as one node. */
export const LOANS_LABEL = "Loans & bills";

export interface FlowNode {
  id: string;
  kind: FlowNodeKind;
  color: FlowColor;
  column: 0 | 1 | 2;
  x: number;
  y: number;
  height: number;
  cents: number;
  label: string;
  sublabel: string;
  /** One line ("Zip $229.99") on the right column, two lines elsewhere. */
  lines: 1 | 2;
  anchor: "start" | "end";
  labelX: number;
  /** Baseline of the first line. */
  labelY: number;
  /** Column 2: the band its label sits on, as tall as the node. */
  band?: { x: number; width: number };
  /** A short leader from the node to a label that had to move. */
  leader?: string;
  /** What it's made of, for its name: "First condo $715.83, …". */
  detail?: string;
}

export interface FlowLink {
  id: string;
  /** The node ids it runs from and to. */
  source: string;
  target: string;
  color: FlowColor;
  d: string;
  /** What flows along this ribbon. */
  cents: number;
  /** "Paycheck, Dec 4 to Buy Now, Pay Later, $123.45": the ribbon's name. */
  label: string;
  /** Where it starts (from column 2, at the end of the band) and ends. */
  x0: number;
  x1: number;
  /** Top and bottom at the source (y0, y1) and the target (y2, y3). */
  y0: number;
  y1: number;
  y2: number;
  y3: number;
}

export interface FlowLayout {
  width: number;
  height: number;
  nodes: FlowNode[];
  links: FlowLink[];
}

const r1 = (n: number) => String(Math.round(n * 10) / 10);

/**
 * Column x positions for a chart `width` wide. Only the space between the
 * columns grows, so a wider card gets longer ribbons, never taller ones.
 */
export function flowColumns(width: number): readonly [number, number, number] {
  const last = Math.max(FLOW_MIN_WIDTH, width) - RIGHT_ROOM;
  // Both sets of ribbons get the same length, to the pixel: a band and the
  // ribbons it splits into meet on a whole pixel, with no seam.
  const ribbon = Math.floor((last - LEFT_ROOM - 2 * NODE_WIDTH - LABEL_GUTTER) / 2);
  return [LEFT_ROOM, LEFT_ROOM + NODE_WIDTH + ribbon, last];
}

/**
 * How wide to draw the chart in a card with `room` for it, and where its
 * sideways scrolling stops (left edges), if it has to scroll: only on
 * screens from 640px (phones get flowBar's bars instead) to 768px. The
 * ribbons are just long enough that at both stops the card's edge cuts
 * across ribbons, never through a label: the first two columns show
 * together, then the last two.
 */
export function flowFit(room: number): { width: number; stops: number[] } {
  if (room >= FLOW_MIN_WIDTH) return { width: room, stops: [] };
  const fixed = LEFT_ROOM + 2 * NODE_WIDTH + LABEL_GUTTER + RIGHT_ROOM;
  const shortest = (FLOW_MIN_WIDTH - fixed) / 2;
  // Column 3's labels start at the first view's edge, or past it.
  const beforeLast = fixed - RIGHT_ROOM + NODE_WIDTH + LABEL_OFFSET[2];
  const ribbon = Math.max(shortest, Math.ceil((room - beforeLast) / 2));
  const width = fixed + 2 * ribbon;
  return { width, stops: [0, width - room] };
}

/** One part of a paycheck's bar on phones, `share` percent of it. */
export interface FlowBarPart {
  kind: "bnpl" | "loans" | "kept" | "shortfall";
  label: string;
  cents: number;
  share: number;
}

/**
 * A paycheck as one stacked bar, for phones: what goes to Buy Now, Pay
 * Later, loans and bills, what's yours, and anything the check can't cover, in the chart's
 * words. The shares add up to 100; parts with nothing in them are left out.
 */
export function flowBar(check: FlowPaycheck): FlowBarPart[] {
  const total = check.netPayCents + check.shortfallCents;
  const parts = [
    { kind: "bnpl", label: "Buy Now, Pay Later", cents: check.bnplCents },
    { kind: "loans", label: LOANS_LABEL, cents: check.loansCents },
    { kind: "shortfall", label: "Not covered", cents: check.shortfallCents },
    { kind: "kept", label: "Yours to keep", cents: check.keptCents },
  ] as const;
  return parts
    .filter((p) => p.cents > 0)
    .map((p) => ({ ...p, share: (p.cents * 100) / total }));
}

/** "Paycheck, Dec 25". */
export function flowPaycheckLabel(check: Pick<FlowPaycheck, "payDate">): string {
  return `Paycheck, ${format(toDate(check.payDate), "MMM d")}`;
}

/** "$529.22, 23%": an amount and its share of the pay. */
export function flowShare(flow: Pick<PaycheckFlow, "payCents">, cents: number): string {
  return `${formatCents(cents)}, ${formatPercent(flow.payCents > 0 ? (cents * 100) / flow.payCents : 0)}`;
}

/**
 * Pure geometry for the chart, `width` wide (at least FLOW_MIN_WIDTH). The
 * height doesn't depend on the width: all pay is always 400px, and the
 * component draws it 1:1 so labels stay 13px.
 */
export function flowLayout(
  flow: PaycheckFlow,
  today: ISODate,
  width: number = FLOW_DESIGN_WIDTH,
): FlowLayout {
  const chartWidth = Math.max(FLOW_MIN_WIDTH, width);
  const columnX = flowColumns(chartWidth);
  const total = flow.payCents + flow.shortfallCents;
  const scale = total > 0 ? VALUE_HEIGHT / total : 0;
  const h = (cents: number) => cents * scale;

  const nodes: FlowNode[] = [];
  const add = (
    column: 0 | 1 | 2,
    gapBefore: number,
    node: Omit<
      FlowNode,
      "column" | "x" | "y" | "height" | "lines" | "anchor" | "labelX" | "labelY"
    >,
  ) => {
    const inColumn = nodes.filter((x) => x.column === column);
    const prev = inColumn[inColumn.length - 1];
    const height = Math.max(MIN_NODE_HEIGHT, h(node.cents));
    // Too short to have its label beside it: make room for it above.
    const above = column === 1 && height < SHORT_NODE;
    const y = prev
      ? prev.y + prev.height + (above ? LABEL_ABOVE + ABOVE_GAP : gapBefore)
      : above ? LABEL_ABOVE : 0;
    const right = column === 2;
    nodes.push({
      ...node,
      column,
      x: columnX[column],
      y,
      height,
      lines: right && (node.kind === "provider" || node.kind === "preview") ? 1 : 2,
      anchor: column === 0 ? "end" : "start",
      labelX:
        column === 0
          ? columnX[0] - LABEL_OFFSET[0]
          : above
            ? columnX[1]
            : columnX[column] + NODE_WIDTH + LABEL_OFFSET[column],
      band:
        column === 1
          ? { x: columnX[1] + NODE_WIDTH, width: LABEL_GUTTER }
          : undefined,
      labelY: 0,
    });
  };

  // Column 1: the paychecks, then anything they can't cover. Labels here
  // must fit the 118px left of the column, so they stay short: no year
  // (the caption under the heading has it) and "Not covered", not
  // "Not covered by these checks".
  flow.paychecks.forEach((c, i) =>
    add(0, GAP, {
      id: `paycheck-${i}`,
      kind: "paycheck",
      color: "income",
      cents: c.netPayCents,
      label: flowPaycheckLabel(c),
      sublabel: formatCents(c.netPayCents),
    }),
  );
  if (flow.shortfallCents > 0) {
    add(0, GAP, {
      id: "shortfall",
      kind: "shortfall",
      color: "shortfall",
      cents: flow.shortfallCents,
      label: "Not covered",
      sublabel: formatCents(flow.shortfallCents),
    });
  }

  // Column 2: BNPL, loans and bills, and what's kept.
  if (flow.bnplCents > 0) {
    add(1, GAP, {
      id: "bnpl",
      kind: "bnpl",
      color: "bnpl",
      cents: flow.bnplCents,
      label: "Buy Now, Pay Later",
      sublabel: flowShare(flow, flow.bnplCents),
    });
  }
  if (flow.loansCents > 0) {
    add(1, GAP, {
      id: "loans",
      kind: "loans",
      color: "loans",
      cents: flow.loansCents,
      label: LOANS_LABEL,
      sublabel: flowShare(flow, flow.loansCents),
      detail: loanList(flow.loans),
    });
  }
  if (flow.keptCents > 0) {
    add(1, GAP, {
      id: "kept",
      kind: "kept",
      color: "income",
      cents: flow.keptCents,
      label: "Yours to keep",
      sublabel: flowShare(flow, flow.keptCents),
    });
  }

  // Column 3: each provider, then everything else.
  flow.byProvider.forEach((p) =>
    add(2, PROVIDER_GAP, {
      id: `provider-${p.provider}`,
      kind: "provider",
      color: p.provider,
      cents: p.cents,
      label: providerLabel(p.provider),
      sublabel: formatCents(p.cents),
    }),
  );
  if (flow.previewCents > 0) {
    add(2, flow.byProvider.length > 0 ? PROVIDER_GAP : 0, {
      id: "preview",
      kind: "preview",
      color: "preview",
      cents: flow.previewCents,
      label: PREVIEW_LABEL,
      sublabel: formatCents(flow.previewCents),
    });
  }
  const providersAbove = flow.byProvider.length > 0 || flow.previewCents > 0;
  if (flow.loansCents > 0) {
    const n = flow.loans.length;
    add(2, providersAbove ? KEPT_OUT_GAP : 0, {
      id: "loans-out",
      kind: "loans-out",
      color: "loans",
      cents: flow.loansCents,
      label: n === 1 ? flow.loans[0].name : `${n} loans and bills`,
      sublabel: formatCents(flow.loansCents),
      detail: loanList(flow.loans),
    });
  }
  if (flow.keptCents > 0) {
    add(2, providersAbove || flow.loansCents > 0 ? KEPT_OUT_GAP : 0, {
      id: "kept-out",
      kind: "kept-out",
      color: "income",
      cents: flow.keptCents,
      label: "Left for everything else",
      sublabel: formatCents(flow.keptCents),
    });
  }

  const nodeBottom = Math.max(0, ...nodes.map((x) => x.y + x.height));
  for (const column of [0, 2] as const) {
    placeLabels(
      nodes.filter((x) => x.column === column),
      nodeBottom,
    );
  }
  // Column 2's labels never need nudging: each is centred beside its node,
  // or in the room made above a short one.
  for (const node of nodes.filter((x) => x.column === 1)) {
    node.labelY =
      node.height < SHORT_NODE
        ? node.y - 25
        : node.y + node.height / 2 - TWO_LINE_BASELINE;
  }

  // Ribbons. Each source node hands out its value top-down in target order;
  // each target node fills top-down in source order.
  const links: FlowLink[] = [];
  const outUsed = new Map<string, number>();
  const inUsed = new Map<string, number>();
  const link = (from: string, to: string, cents: number, color: FlowColor) => {
    if (cents <= 0) return;
    const a = nodes.find((x) => x.id === from);
    const b = nodes.find((x) => x.id === to);
    if (!a || !b) return;
    const y0 = a.y + (outUsed.get(from) ?? 0);
    const y2 = b.y + (inUsed.get(to) ?? 0);
    const width = h(cents);
    outUsed.set(from, (outUsed.get(from) ?? 0) + width);
    inUsed.set(to, (inUsed.get(to) ?? 0) + width);
    const y1 = y0 + width;
    const y3 = y2 + width;
    const x0 = a.x + NODE_WIDTH + (a.column === 1 ? LABEL_GUTTER : 0);
    const x1 = b.x;
    const xm = (x0 + x1) / 2;
    links.push({
      id: `${from}-${to}`,
      source: from,
      target: to,
      color,
      cents,
      label: `${a.label} to ${b.label}, ${formatCents(cents)}`,
      x0,
      x1,
      d:
        `M${r1(x0)} ${r1(y0)} C${r1(xm)} ${r1(y0)} ${r1(xm)} ${r1(y2)} ${r1(x1)} ${r1(y2)} ` +
        `L${r1(x1)} ${r1(y3)} C${r1(xm)} ${r1(y3)} ${r1(xm)} ${r1(y1)} ${r1(x0)} ${r1(y1)} Z`,
      y0,
      y1,
      y2,
      y3,
    });
  };

  // Paychecks into BNPL first (so BNPL fills in check order), then loans
  // and bills, then kept.
  flow.paychecks.forEach((c, i) => {
    link(`paycheck-${i}`, "bnpl", c.bnplCents, "bnpl");
    link(`paycheck-${i}`, "loans", c.loansCents, "loans");
    link(`paycheck-${i}`, "kept", c.keptCents, "income");
  });
  const covered = (key: "bnplCents" | "loansCents") => flow.paychecks.reduce((s, c) => s + c[key], 0);
  link("shortfall", "bnpl", flow.bnplCents - covered("bnplCents"), "shortfall");
  link("shortfall", "loans", flow.loansCents - covered("loansCents"), "shortfall");
  flow.byProvider.forEach((p) =>
    link("bnpl", `provider-${p.provider}`, p.cents, p.provider),
  );
  link("bnpl", "preview", flow.previewCents, "preview");
  link("loans", "loans-out", flow.loansCents, "loans");
  link("kept", "kept-out", flow.keptCents, "income");

  const labelBottom = Math.max(
    0,
    ...nodes.map((x) => labelCenter(x) + room(x) / 2),
  );
  return {
    width: chartWidth,
    height: Math.ceil(Math.max(nodeBottom, labelBottom) + 4),
    nodes,
    links,
  };
}

function room(node: FlowNode): number {
  return node.lines === 1 ? ONE_LINE : TWO_LINES;
}

/** First baseline of a two-line label, above its centre (capitals to second baseline). */
const TWO_LINE_BASELINE = 4;

/** The label's vertical centre, from its first baseline. */
function labelCenter(node: FlowNode): number {
  return node.lines === 1 ? node.labelY - 4.5 : node.labelY + TWO_LINE_BASELINE;
}

/** The hover amount's box: 24px tall, 4px clear of the node, 2px inside the chart. */
const TAG_HEIGHT = 24;
const TAG_GAP = 4;

/**
 * Where a hovered ribbon's amount goes: at the ribbon's end, just before the
 * node it runs to. Its right edge is at `right`, so it stays over ribbons
 * and never reaches a label. `y` is its centre, kept inside the chart.
 */
export function flowTag(
  link: Pick<FlowLink, "x1" | "y2" | "y3">,
  height: number,
): { right: number; y: number } {
  const edge = TAG_HEIGHT / 2 + 2;
  return {
    right: link.x1 - TAG_GAP,
    y: Math.min(height - edge, Math.max(edge, (link.y2 + link.y3) / 2)),
  };
}

/**
 * Centres each label on its node, then nudges labels apart so none overlap:
 * a pass down the column, then a pass up from the bottom edge. A label that
 * ends up away from its node gets a short leader line.
 */
function placeLabels(column: FlowNode[], bottom: number) {
  const centers = column.map((x) => x.y + x.height / 2);
  const gap = (i: number) => (room(column[i - 1]) + room(column[i])) / 2;
  const pushDown = () => {
    for (let i = 0; i < column.length; i++) {
      const min = i === 0 ? room(column[0]) / 2 : centers[i - 1] + gap(i);
      centers[i] = Math.max(centers[i], min);
    }
  };

  pushDown();
  // If the last label now hangs below the chart, lift it back to the bottom
  // edge and push the ones above it up to make room.
  const last = column.length - 1;
  if (last >= 0) {
    centers[last] = Math.min(
      centers[last],
      Math.max(
        bottom - room(column[last]) / 2,
        column[last].y + column[last].height / 2,
      ),
    );
    for (let i = last - 1; i >= 0; i--) {
      centers[i] = Math.min(centers[i], centers[i + 1] - gap(i + 1));
    }
  }
  // The top edge wins over the bottom one.
  pushDown();

  column.forEach((node, i) => {
    const c = centers[i];
    node.labelY = node.lines === 1 ? c + 4.5 : c - TWO_LINE_BASELINE;
    const nodeCenter = node.y + node.height / 2;
    if (Math.abs(c - nodeCenter) > 1) {
      node.leader =
        node.anchor === "start"
          ? `M${r1(node.x + NODE_WIDTH + 3)} ${r1(nodeCenter)} H${r1(node.x + NODE_WIDTH + 8)} L${r1(node.x + NODE_WIDTH + 13)} ${r1(c)}`
          : `M${r1(node.x - 3)} ${r1(nodeCenter)} L${r1(node.x - 9)} ${r1(c)}`;
    }
  });
}

/** A node or a ribbon picked in the chart (hovered, focused or tapped). */
export type FlowFocus = { kind: "node" | "link"; id: string };

/**
 * What stays lit when `focus` is picked: its path through the chart.
 * Everything upstream of it (where the money comes from) and downstream
 * (where it goes), but not sideways: Afterpay lights up Buy Now, Pay Later
 * and the paychecks feeding it, not what's kept. A ribbon lights its own
 * two ends and their paths.
 */
export function flowPath(
  layout: Pick<FlowLayout, "links">,
  focus: FlowFocus,
): { nodes: Set<string>; links: Set<string> } {
  const nodes = new Set<string>();
  const links = new Set<string>();

  const walk = (start: string, direction: "up" | "down") => {
    const queue = [start];
    while (queue.length) {
      const id = queue.shift()!;
      nodes.add(id);
      for (const l of layout.links) {
        const from = direction === "up" ? l.target : l.source;
        const to = direction === "up" ? l.source : l.target;
        if (from === id && !links.has(l.id)) {
          links.add(l.id);
          queue.push(to);
        }
      }
    }
  };

  if (focus.kind === "node") {
    walk(focus.id, "up");
    walk(focus.id, "down");
  } else {
    const link = layout.links.find((l) => l.id === focus.id);
    if (!link) return { nodes, links };
    links.add(link.id);
    walk(link.source, "up");
    walk(link.target, "down");
  }
  return { nodes, links };
}

/** A node's name for screen readers, with its amount: "Afterpay, $105.00". */
export function flowNodeLabel(node: Pick<FlowNode, "label" | "sublabel" | "detail">): string {
  return `${node.label}, ${node.sublabel}${node.detail ? `: ${node.detail}` : ""}`;
}
