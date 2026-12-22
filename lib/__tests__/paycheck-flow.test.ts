import { describe, expect, it } from "vitest";
import { demoItems } from "@/lib/demo";
import {
  flowBar,
  flowCaption,
  FLOW_DESIGN_WIDTH,
  FLOW_MIN_WIDTH,
  flowColumns,
  flowFit,
  flowLayout,
  flowNodeLabel,
  flowPath,
  flowSummary,
  flowTag,
  paycheckFlow,
  type FlowNode,
  type PaycheckFlow,
} from "@/lib/paycheck-flow";
import type {
  Payment,
  PaymentStatus,
  PaySchedule,
  Plan,
  Provider,
} from "@/lib/types";

// The sample data on a Tuesday: paid Fridays Dec 4 and Dec 18, $1,150 each.
const SAMPLE_DAY = "2026-12-01";

function sample() {
  const { items, paySchedule } = demoItems(SAMPLE_DAY);
  return paycheckFlow(items, paySchedule, SAMPLE_DAY);
}

// Monday Nov 30 2026; paid every other Friday from Dec 4, $1,000 a check.
const TODAY = "2026-11-30";
const SCHEDULE: PaySchedule = {
  frequency: "biweekly",
  nextPayDate: "2026-12-04",
  netPayCents: 100000,
};

function plan(id: string, provider: Provider = "afterpay"): Plan {
  return {
    id,
    provider,
    merchant: `Store ${id}`,
    purchaseCents: 10000,
    planType: "pay_in_4",
    startDate: "2026-11-01",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    createdAt: "2026-11-01T12:00:00.000Z",
  };
}

function pay(
  planId: string,
  index: number,
  dueDate: string,
  amountCents: number,
  status: PaymentStatus = "upcoming",
): Payment {
  return { id: `${planId}-${index}`, planId, dueDate, amountCents, status };
}

/** Every column of the chart carries the same total. */
function expectBalanced(flow: PaycheckFlow) {
  const pay = flow.paychecks.reduce((s, c) => s + c.netPayCents, 0);
  expect(flow.payCents).toBe(pay);
  expect(flow.payCents + flow.shortfallCents).toBe(
    flow.bnplCents + flow.keptCents,
  );
  expect(flow.byProvider.reduce((s, p) => s + p.cents, 0)).toBe(flow.bnplCents);
  for (const c of flow.paychecks) {
    expect(c.bnplCents + c.keptCents).toBe(c.netPayCents);
    expect(c.bnplCents + c.shortfallCents).toBe(c.committedCents);
  }
}

describe("paycheckFlow: the sample data on 2026-12-01", () => {
  it("splits the Dec 4 and Dec 18 checks into BNPL and kept", () => {
    const flow = sample();
    expect(flow.paychecks).toEqual([
      {
        payDate: "2026-12-04",
        netPayCents: 115000,
        committedCents: 33848,
        bnplCents: 33848,
        loansDueCents: 0,
        loansCents: 0,
        keptCents: 81152,
        shortfallCents: 0,
        overdueCents: 3500,
      },
      {
        payDate: "2026-12-18",
        netPayCents: 115000,
        committedCents: 19074,
        bnplCents: 19074,
        loansDueCents: 0,
        loansCents: 0,
        keptCents: 95926,
        shortfallCents: 0,
        overdueCents: 0,
      },
    ]);
    expect(flow.payCents).toBe(230000);
    expect(flow.bnplCents).toBe(52922);
    expect(flow.keptCents).toBe(177078);
    expect(flow.shortfallCents).toBe(0);
    expectBalanced(flow);
  });

  it("splits BNPL by provider, largest first", () => {
    expect(sample().byProvider).toEqual([
      { provider: "zip", cents: 22999 },
      { provider: "affirm", cents: 11725 },
      { provider: "afterpay", cents: 10500 },
      { provider: "klarna", cents: 4498 },
      { provider: "paypal", cents: 3200 },
    ]);
  });

  it("covers Dec 4 through Dec 31, overdue included", () => {
    const flow = sample();
    expect(flow.startDate).toBe("2026-12-04");
    expect(flow.endDate).toBe("2026-12-31");
    expect(flow.includesOverdue).toBe(true);
  });
});

describe("paycheckFlow: which payments count", () => {
  it("leaves out paid payments and counts missed ones", () => {
    const flow = paycheckFlow(
      [
        {
          plan: plan("a"),
          payments: [
            pay("a", 0, "2026-12-05", 1000, "paid"),
            pay("a", 1, "2026-12-06", 2000, "missed"),
            pay("a", 2, "2026-12-07", 4000),
          ],
        },
      ],
      SCHEDULE,
      TODAY,
    );
    expect(flow.paychecks[0].committedCents).toBe(6000);
    expectBalanced(flow);
  });

  it("puts overdue payments on the first check only", () => {
    const flow = paycheckFlow(
      [
        {
          plan: plan("a"),
          payments: [
            pay("a", 0, "2026-11-20", 1500),
            pay("a", 1, "2026-12-20", 2500),
          ],
        },
      ],
      SCHEDULE,
      TODAY,
    );
    expect(flow.paychecks.map((c) => c.overdueCents)).toEqual([1500, 0]);
    expect(flow.paychecks.map((c) => c.committedCents)).toEqual([1500, 2500]);
    expect(flow.includesOverdue).toBe(true);
  });

  it("leaves out payments due before the first payday (paid from money on hand)", () => {
    const flow = paycheckFlow(
      [{ plan: plan("a"), payments: [pay("a", 0, "2026-12-02", 1500)] }],
      SCHEDULE,
      TODAY,
    );
    expect(flow.bnplCents).toBe(0);
    expect(flow.byProvider).toEqual([]);
    expect(flow.includesOverdue).toBe(false);
  });

  it("leaves out payments after the last check's window", () => {
    // Windows: Dec 4–17 and Dec 18–31. Jan 1 is the third check's.
    const flow = paycheckFlow(
      [
        {
          plan: plan("a"),
          payments: [
            pay("a", 0, "2026-12-31", 1000),
            pay("a", 1, "2027-01-01", 9000),
          ],
        },
      ],
      SCHEDULE,
      TODAY,
    );
    expect(flow.bnplCents).toBe(1000);
  });

  it("takes any number of checks", () => {
    const items = [
      {
        plan: plan("a"),
        payments: [
          pay("a", 0, "2026-12-05", 1000),
          pay("a", 1, "2026-12-19", 1000),
          pay("a", 2, "2027-01-02", 1000),
        ],
      },
    ];
    const one = paycheckFlow(items, SCHEDULE, TODAY, 1);
    expect(one.paychecks).toHaveLength(1);
    expect(one.bnplCents).toBe(1000);
    expect(one.endDate).toBe("2026-12-17");

    const three = paycheckFlow(items, SCHEDULE, TODAY, 3);
    expect(three.paychecks.map((c) => c.payDate)).toEqual([
      "2026-12-04",
      "2026-12-18",
      "2027-01-01",
    ]);
    expect(three.bnplCents).toBe(3000);
    expect(three.endDate).toBe("2027-01-14");
    expectBalanced(three);
  });

  it("with nothing due, keeps every dollar", () => {
    const flow = paycheckFlow([], SCHEDULE, TODAY);
    expect(flow.bnplCents).toBe(0);
    expect(flow.keptCents).toBe(200000);
    expect(flow.byProvider).toEqual([]);
    expectBalanced(flow);
  });

  it("when BNPL is more than a check, the rest is a shortfall", () => {
    const flow = paycheckFlow(
      [
        {
          plan: plan("a"),
          payments: [
            pay("a", 0, "2026-12-05", 130000),
            pay("a", 1, "2026-12-20", 40000),
          ],
        },
      ],
      SCHEDULE,
      TODAY,
    );
    expect(flow.paychecks[0]).toMatchObject({
      committedCents: 130000,
      bnplCents: 100000,
      keptCents: 0,
      shortfallCents: 30000,
    });
    expect(flow.shortfallCents).toBe(30000);
    expect(flow.bnplCents).toBe(170000);
    expect(flow.keptCents).toBe(60000);
    expectBalanced(flow);
  });

  it("breaks provider ties in the provider list order", () => {
    const flow = paycheckFlow(
      [
        { plan: plan("z", "zip"), payments: [pay("z", 0, "2026-12-05", 500)] },
        {
          plan: plan("k", "klarna"),
          payments: [pay("k", 0, "2026-12-06", 500)],
        },
        {
          plan: plan("a", "afterpay"),
          payments: [pay("a", 0, "2026-12-07", 500)],
        },
      ],
      SCHEDULE,
      TODAY,
    );
    expect(flow.byProvider.map((p) => p.provider)).toEqual([
      "afterpay",
      "klarna",
      "zip",
    ]);
  });
});

describe("flowSummary and flowCaption", () => {
  it("describes the sample in one sentence", () => {
    expect(flowSummary(sample(), SAMPLE_DAY)).toBe(
      "Where your Dec 4 and Dec 18 paychecks go: $529.22 to Buy Now, Pay Later (Zip $229.99, Affirm $117.25, Afterpay $105.00, Klarna $44.98, PayPal Pay in 4 $32.00) and $1,770.78 left for you.",
    );
  });

  it("says so when nothing is due", () => {
    expect(flowSummary(paycheckFlow([], SCHEDULE, TODAY, 1), TODAY)).toBe(
      "Where your Dec 4 paycheck goes: nothing to Buy Now, Pay Later, so all $1,000.00 is left for you.",
    );
  });

  it("names a shortfall", () => {
    const flow = paycheckFlow(
      [{ plan: plan("a"), payments: [pay("a", 0, "2026-12-05", 130000)] }],
      SCHEDULE,
      TODAY,
      1,
    );
    expect(flowSummary(flow, TODAY)).toBe(
      "Where your Dec 4 paycheck goes: $1,300.00 to Buy Now, Pay Later (Afterpay $1,300.00) and $0.00 left for you. That's $300.00 more than this check.",
    );
  });

  it("captions the date range, with the year, and notes overdue payments", () => {
    expect(flowCaption(sample(), SAMPLE_DAY)).toBe(
      "Dec 4 – Dec 31, 2026, overdue payments included",
    );
    expect(flowCaption(paycheckFlow([], SCHEDULE, TODAY, 3), TODAY)).toBe(
      "Dec 4, 2026 – Jan 14, 2027",
    );
  });
});

describe("flowLayout", () => {
  const layout = flowLayout(sample(), SAMPLE_DAY);
  const node = (id: string) => {
    const n = layout.nodes.find((x) => x.id === id);
    if (!n) throw new Error(`no node ${id}`);
    return n;
  };

  it("uses the design's geometry: 400px for all pay, 16px gaps, 3 columns", () => {
    expect(layout.width).toBe(905);
    expect(node("paycheck-0")).toMatchObject({ x: 130, y: 0, height: 200 });
    expect(node("paycheck-1")).toMatchObject({ x: 130, y: 216, height: 200 });
    expect(node("bnpl")).toMatchObject({ x: 345, y: 0 });
    expect(node("bnpl").height).toBeCloseTo(92.03, 1);
    expect(node("kept").y).toBeCloseTo(108.03, 1);
    expect(node("kept").height).toBeCloseTo(307.96, 1);
    expect(node("provider-zip")).toMatchObject({ x: 703, y: 0 });
    expect(node("provider-zip").height).toBeCloseTo(40, 0);
    // 9px between providers, 17px before "Left for everything else".
    expect(node("provider-affirm").y).toBeCloseTo(49, 0);
    const paypal = node("provider-paypal");
    expect(node("kept-out").y).toBeCloseTo(paypal.y + paypal.height + 17, 5);
  });

  it("labels each node with its name and amount", () => {
    expect(node("paycheck-0")).toMatchObject({
      label: "Paycheck, Dec 4",
      sublabel: "$1,150.00",
      anchor: "end",
      labelX: 118,
    });
    expect(node("bnpl")).toMatchObject({
      label: "Buy Now, Pay Later",
      sublabel: "$529.22, 23%",
      anchor: "start",
      labelX: 373,
    });
    expect(node("kept")).toMatchObject({
      label: "Yours to keep",
      sublabel: "$1,770.78, 77%",
    });
    expect(node("provider-paypal")).toMatchObject({
      label: "PayPal Pay in 4",
      sublabel: "$32.00",
      anchor: "start",
      labelX: 733,
    });
    expect(node("kept-out")).toMatchObject({
      label: "Left for everything else",
      sublabel: "$1,770.78",
    });
  });

  it("centres labels on their nodes", () => {
    // Two-line labels, in every column: name 4px above the centre, amount
    // 13px below.
    for (const id of ["paycheck-0", "paycheck-1", "bnpl", "kept", "kept-out"]) {
      const n = node(id);
      expect(n.labelY, id).toBeCloseTo(n.y + n.height / 2 - 4, 5);
    }
    // One-line labels sit 4.5px below the centre.
    expect(node("provider-zip").labelY).toBeCloseTo(20 + 4.5, 0);
  });

  it("keeps provider labels 21px apart, with a leader for a moved one", () => {
    const providers = layout.nodes.filter((n) => n.kind === "provider");
    for (let i = 1; i < providers.length; i++) {
      expect(
        providers[i].labelY - providers[i - 1].labelY,
      ).toBeGreaterThanOrEqual(21 - 1e-9);
    }
    // PayPal's 5.6px node sits right under Klarna's label, so it moves down.
    expect(node("provider-paypal").leader).toMatch(
      /^M718 [\d.]+ H723 L728 [\d.]+$/,
    );
    expect(node("provider-zip").leader).toBeUndefined();
    expect(node("provider-paypal").labelY).toBeCloseTo(135.1, 0);
  });

  it("draws one ribbon per flow, each as wide at both ends", () => {
    // 2 paychecks × (BNPL, kept) + 5 providers + kept → kept-out.
    expect(layout.links).toHaveLength(10);
    for (const link of layout.links) {
      expect(link.d).toMatch(/^M[\d.]+ [\d.]+ C.* Z$/);
      expect(link.y1 - link.y0).toBeCloseTo(link.y3 - link.y2, 5);
    }
    expect(layout.links.filter((l) => l.color === "bnpl")).toHaveLength(2);
    expect(layout.links.filter((l) => l.color === "income")).toHaveLength(3);
  });

  it("names each ribbon with its exact amount, for hover and screen readers", () => {
    const flow = sample();
    const bnplIn = layout.links.filter((l) => l.id.endsWith("-bnpl"));
    // What flows into BNPL adds up to BNPL exactly, to the cent.
    expect(bnplIn.reduce((s, l) => s + l.cents, 0)).toBe(flow.bnplCents);
    const out = layout.links.filter((l) => l.id.startsWith("bnpl-"));
    expect(out.reduce((s, l) => s + l.cents, 0)).toBe(flow.bnplCents);
    for (const link of layout.links) {
      expect(link.label).toMatch(/ to .*, \$[\d,]+\.\d\d$/);
    }
    expect(bnplIn[0].label).toMatch(/^Paycheck, \w{3} \d+ to Buy Now, Pay Later, \$/);
  });

  it("stretches only sideways on a wide card", () => {
    const wide = flowLayout(sample(), SAMPLE_DAY, 1600);
    expect(wide.width).toBe(1600);
    // Label room stays fixed; the space between the columns grows.
    expect(flowColumns(1600)).toEqual([130, 692, 1398]);
    const byId = (id: string) => wide.nodes.find((n) => n.id === id)!;
    expect(byId("paycheck-0")).toMatchObject({ x: 130, labelX: 118 });
    expect(byId("bnpl").x).toBe(692);
    expect(byId("provider-zip")).toMatchObject({ x: 1398, labelX: 1428 });
    // Same height, same vertical geometry, same label positions.
    expect(wide.height).toBe(layout.height);
    for (const n of layout.nodes) {
      expect(byId(n.id)).toMatchObject({
        y: n.y,
        height: n.height,
        labelY: n.labelY,
      });
    }
    for (const [i, link] of wide.links.entries()) {
      expect([link.y0, link.y1, link.y2, link.y3]).toEqual([
        layout.links[i].y0,
        layout.links[i].y1,
        layout.links[i].y2,
        layout.links[i].y3,
      ]);
    }
  });

  it("is 905px by default and never goes below 670px", () => {
    expect(flowColumns(FLOW_DESIGN_WIDTH)).toEqual([130, 345, 703]);
    expect(flowLayout(sample(), SAMPLE_DAY, 500).width).toBe(FLOW_MIN_WIDTH);
    expect(flowColumns(500)).toEqual(flowColumns(FLOW_MIN_WIDTH));
  });

  it("is tall enough for every node and label", () => {
    const bottom = Math.max(...layout.nodes.map((n) => n.y + n.height));
    expect(layout.height).toBeGreaterThanOrEqual(bottom);
  });

  it("gives tiny amounts a visible node", () => {
    const flow = paycheckFlow(
      [{ plan: plan("a"), payments: [pay("a", 0, "2026-12-05", 1)] }],
      SCHEDULE,
      TODAY,
    );
    const tiny = flowLayout(flow, TODAY).nodes.find(
      (n) => n.id === "provider-afterpay",
    );
    expect(tiny?.height).toBe(3);
  });

  it("keeps left-column labels short enough for their 118px", () => {
    // Late December: the second check is in the next year. The year is in
    // the caption, so the label leaves it out instead of being clipped.
    const flow = paycheckFlow(
      [{ plan: plan("a"), payments: [pay("a", 0, "2026-12-26", 500000)] }],
      { frequency: "biweekly", nextPayDate: "2026-12-25", netPayCents: 100000 },
      "2026-12-20",
    );
    const left = flowLayout(flow, "2026-12-20").nodes.filter(
      (n) => n.column === 0,
    );
    expect(left.map((n) => n.label)).toEqual([
      "Paycheck, Dec 25",
      "Paycheck, Jan 8",
      "Not covered",
    ]);
    // "Paycheck, Dec 25" is the longest a label gets: 16 characters.
    for (const n of left) expect(n.label.length).toBeLessThanOrEqual(16);
    expect(flowCaption(flow, "2026-12-20")).toContain("2027");
  });

  it("adds a shortfall node that feeds BNPL", () => {
    const flow = paycheckFlow(
      [{ plan: plan("a"), payments: [pay("a", 0, "2026-12-05", 130000)] }],
      SCHEDULE,
      TODAY,
      1,
    );
    const l = flowLayout(flow, TODAY);
    expect(l.nodes.find((n) => n.id === "shortfall")).toMatchObject({
      kind: "shortfall",
      label: "Not covered",
      sublabel: "$300.00",
    });
    expect(l.links.filter((x) => x.color === "shortfall")).toHaveLength(1);
    // No money kept, so no "kept" nodes or ribbons.
    expect(l.nodes.some((n) => n.id === "kept")).toBe(false);
  });
});

describe("labels never touch a ribbon", () => {
  // Label widths, measured in Chrome at 13px/700 (Buy Now, Pay Later at
  // 13.5px/700, Loans & bills at 13px/600) and 12.5px/500.
  const NAMES: Record<string, number> = {
    "Buy Now, Pay Later": 121.6, "Loans & bills": 76.2, "Yours to keep": 84, "Left for everything else": 146,
    "This purchase": 88, "PayPal Pay in 4": 93, "Not covered": 78,
  };
  const width = (n: FlowNode) => {
    const name = NAMES[n.label] ?? n.label.length * 7.2;
    const amount = n.sublabel.length * 7;
    return n.lines === 1 ? name + 8 + amount : Math.max(name, amount);
  };
  const box = (n: FlowNode) => {
    const w = width(n);
    const left = n.anchor === "end" ? n.labelX - w : n.labelX;
    return { left, right: left + w, top: n.labelY - 11, bottom: n.labelY + (n.lines === 1 ? 4 : 21) };
  };
  type Box = ReturnType<typeof box>;
  const hit = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const mk = (bnpl: number, count: number, net: number) =>
    paycheckFlow(
      bnpl ? [{ plan: plan("a", "paypal"), payments: [pay("a", 0, "2026-12-05", bnpl)] }] : [],
      { ...SCHEDULE, netPayCents: net }, TODAY, count,
    );
  const withBills = (bnpl: number, cents: number, net = 100000) =>
    paycheckFlow(
      bnpl ? [{ plan: plan("a", "paypal"), payments: [pay("a", 0, "2026-12-05", bnpl)] }] : [],
      { ...SCHEDULE, netPayCents: net }, TODAY, 2,
      { bills: [{ id: "b", name: "Rent", amountCents: cents, frequency: "monthly", dueDate: "2026-12-06", category: "housing", createdAt: "" }] },
    );
  const cases: [string, PaycheckFlow][] = [
    ["sample data", sample()],
    ["one paycheck", mk(20000, 1, 100000)],
    ["no BNPL", mk(0, 2, 100000)],
    ["no BNPL, one paycheck", mk(0, 1, 100000)],
    ["$12,345.67 owed and paid", mk(1234567, 2, 1234567)],
    ["a sliver of BNPL", mk(500, 2, 100000)],
    ["a sliver kept", mk(199500, 1, 200000)],
    ["more than the check", mk(1234567, 1, 100000)],
    ["loans and bills", withBills(20000, 60000)],
    ["mostly loans and bills", withBills(500, 99000)],
    ["a sliver of loans and bills", withBills(20000, 500)],
    ["loans and bills, no BNPL", withBills(0, 60000)],
    ["loans and bills past the check", withBills(20000, 1234567)],
  ];

  it.each(cases)("%s", (_, flow) => {
    for (const w of [670, 686, 905, 942, 1102, 1600, flowFit(540).width]) {
      const l = flowLayout(flow, TODAY, w);
      const labels = l.nodes.map(box);
      labels.forEach((b, i) => {
        // Inside the chart, so never clipped.
        expect(b.left, l.nodes[i].id).toBeGreaterThanOrEqual(0);
        expect(b.right, l.nodes[i].id).toBeLessThanOrEqual(l.width);
        expect(b.top, l.nodes[i].id).toBeGreaterThanOrEqual(-1);
        expect(b.bottom, l.nodes[i].id).toBeLessThanOrEqual(l.height);
        for (const other of labels.slice(i + 1)) expect(hit(b, other)).toBe(false);
        // A ribbon stays between its ends, so its box is enough to check.
        for (const k of l.links) {
          const ribbon = { left: k.x0, right: k.x1, top: Math.min(k.y0, k.y2), bottom: Math.max(k.y1, k.y3) };
          expect(hit(b, ribbon), `${l.nodes[i].id} / ${k.id} at ${w}`).toBe(false);
        }
      });
      // The hover amount: inside the chart, over ribbons, clear of labels.
      for (const k of l.links) {
        const t = flowTag(k, l.height);
        const tag = { left: t.right - 81, right: t.right, top: t.y - 12, bottom: t.y + 12 };
        expect(tag.top).toBeGreaterThanOrEqual(0);
        expect(tag.bottom).toBeLessThanOrEqual(l.height);
        expect(tag.left).toBeGreaterThanOrEqual(k.x0);
        for (const b of labels) expect(hit(tag, b)).toBe(false);
      }
    }
  });

  it.each(cases)("scrolling on a small screen never stops with a label cut off: %s", (_, flow) => {
    for (let room = 460; room < 670; room++) {
      const { width: w, stops } = flowFit(room);
      const l = flowLayout(flow, TODAY, w);
      expect(l.width).toBe(w);
      expect(stops[0]).toBe(0);
      expect(stops.at(-1)).toBeCloseTo(w - room, 5);
      const seen = new Set<string>();
      for (const n of l.nodes) {
        const b = box(n);
        for (const x of stops) {
          const inside = b.left >= x - 0.5 && b.right <= x + room + 0.5;
          const outside = b.right <= x + 0.5 || b.left >= x + room - 0.5;
          expect(inside || outside, `${n.id} at ${x}, ${room} wide`).toBe(true);
          if (inside) seen.add(n.id);
        }
      }
      // And every label shows in full at one of the stops.
      expect(seen.size, `${room} wide`).toBe(l.nodes.length);
    }
    expect(flowFit(670)).toEqual({ width: 670, stops: [] });
  });

  it.each(cases)("a band joins each middle node to its ribbons: %s", (_, flow) => {
    for (const w of [670, 943, 1102]) {
      const l = flowLayout(flow, TODAY, w);
      for (const n of l.nodes) {
        const out = l.links.filter((k) => k.source === n.id);
        if (n.column !== 1) {
          expect(n.band).toBeUndefined();
          // No gap here either: ribbons leave column 1 at the node.
          for (const k of out) expect(k.x0).toBe(n.x + 12);
          continue;
        }
        if (n.kind === "loans") {
          // It ends here: no band, and nothing goes on from it.
          expect(n.band).toBeUndefined();
          expect(out).toEqual([]);
          continue;
        }
        expect(n.band!.x).toBe(n.x + 12);
        expect(out.length).toBeGreaterThan(0);
        for (const k of out) {
          expect(k.x0).toBe(n.band!.x + n.band!.width);
          expect(k.y0).toBeGreaterThanOrEqual(n.y - 1e-6);
          expect(k.y1).toBeLessThanOrEqual(n.y + n.height + 1e-6);
        }
        // The label is on the band (16px in), unless the node is too short.
        if (n.height >= 36) {
          expect(n.labelX).toBe(n.x + 12 + 16);
          expect(box(n).right).toBeLessThanOrEqual(n.band!.x + n.band!.width);
          expect(box(n).top).toBeGreaterThanOrEqual(n.y);
          expect(box(n).bottom).toBeLessThanOrEqual(n.y + n.height);
        }
      }
    }
  });

  it.each(cases)("the phone's bars add up to the same money: %s", (_, flow) => {
    const parts = flow.paychecks.map(flowBar);
    const total = (kind: string) => parts.flat().filter((p) => p.kind === kind).reduce((s, p) => s + p.cents, 0);
    expect(total("bnpl") + total("loans") + total("shortfall")).toBe(flow.bnplCents + flow.loansCents);
    expect(total("kept")).toBe(flow.keptCents);
    for (const bar of parts) expect(bar.reduce((s, p) => s + p.share, 0)).toBeCloseTo(100, 6);
  });

  it("puts a short middle node's label just above it", () => {
    const l = flowLayout(mk(500, 2, 100000), TODAY);
    const bnpl = l.nodes.find((n) => n.id === "bnpl")!;
    expect(bnpl.height).toBeLessThan(36);
    expect(bnpl.labelX).toBe(bnpl.x);
    expect(box(bnpl).bottom).toBeLessThan(bnpl.y);
    expect(bnpl.y - box(bnpl).bottom).toBeLessThan(6);
  });
});

describe("flowPath", () => {
  const layout = () => flowLayout(sample(), SAMPLE_DAY);
  const sorted = (set: Set<string>) => [...set].sort();

  it("lights a provider, Buy Now, Pay Later and the paychecks feeding it", () => {
    const path = flowPath(layout(), { kind: "node", id: "provider-afterpay" });
    expect(sorted(path.nodes)).toEqual(["bnpl", "paycheck-0", "paycheck-1", "provider-afterpay"]);
    expect(sorted(path.links)).toEqual(["bnpl-provider-afterpay", "paycheck-0-bnpl", "paycheck-1-bnpl"]);
  });

  it("doesn't spread sideways to the money that's kept", () => {
    const path = flowPath(layout(), { kind: "node", id: "provider-zip" });
    expect(path.nodes.has("kept")).toBe(false);
    expect(path.nodes.has("provider-afterpay")).toBe(false);
  });

  it("lights everything downstream of a paycheck", () => {
    const l = layout();
    const path = flowPath(l, { kind: "node", id: "paycheck-0" });
    expect(path.nodes.has("paycheck-1")).toBe(false);
    expect(path.nodes.has("kept-out")).toBe(true);
    for (const p of sample().byProvider) {
      expect(path.nodes.has(`provider-${p.provider}`)).toBe(true);
    }
  });

  it("lights a ribbon, its two ends and their paths", () => {
    const path = flowPath(layout(), { kind: "link", id: "bnpl-provider-klarna" });
    expect(sorted(path.nodes)).toEqual(["bnpl", "paycheck-0", "paycheck-1", "provider-klarna"]);
    expect(path.links.has("bnpl-provider-afterpay")).toBe(false);
  });

  it("lights nothing for a ribbon that isn't there", () => {
    const path = flowPath(layout(), { kind: "link", id: "nope" });
    expect(path.nodes.size + path.links.size).toBe(0);
  });

  it("gives every link its two ends", () => {
    const l = layout();
    const ids = new Set(l.nodes.map((n) => n.id));
    for (const link of l.links) {
      expect(ids.has(link.source) && ids.has(link.target)).toBe(true);
      expect(link.id).toBe(`${link.source}-${link.target}`);
    }
  });
});

describe("flowNodeLabel", () => {
  it("says the node's name and amount", () => {
    const node = flowLayout(sample(), SAMPLE_DAY).nodes.find((n) => n.id === "provider-afterpay")!;
    expect(flowNodeLabel(node)).toMatch(/^Afterpay, \$\d/);
  });
});

describe("preview mode (/check)", () => {
  // Two plans: an existing Afterpay one and the one being tried.
  const items = [
    { plan: plan("have", "afterpay"), payments: [pay("have", 0, "2026-12-08", 3000)] },
    {
      plan: plan("try", "afterpay"),
      payments: [
        pay("try", 0, "2026-12-04", 12500),
        pay("try", 1, "2026-12-18", 12500),
        pay("try", 2, "2027-01-01", 12500),
      ],
    },
  ];

  it("keeps the tried plan out of its provider and counts it on its own", () => {
    const flow = paycheckFlow(items, SCHEDULE, TODAY, 2, { previewPlanId: "try" });
    expect(flow.byProvider).toEqual([{ provider: "afterpay", cents: 3000 }]);
    expect(flow.previewCents).toBe(25000);
    expect(flow.bnplCents).toBe(28000);
  });

  it("without a preview id, everything is the provider's, and previewCents is 0", () => {
    const flow = paycheckFlow(items, SCHEDULE, TODAY);
    expect(flow.byProvider).toEqual([{ provider: "afterpay", cents: 28000 }]);
    expect(flow.previewCents).toBe(0);
  });

  it("draws it as its own node and ribbon, coloured 'preview', between the providers and what's left", () => {
    const flow = paycheckFlow(items, SCHEDULE, TODAY, 2, { previewPlanId: "try" });
    const layout = flowLayout(flow, TODAY);
    const right = layout.nodes.filter((n) => n.column === 2).map((n) => n.id);
    expect(right).toEqual(["provider-afterpay", "preview", "kept-out"]);
    const node = layout.nodes.find((n) => n.id === "preview")!;
    expect(node).toMatchObject({ kind: "preview", color: "preview", label: "This purchase", sublabel: "$250.00", lines: 1 });
    const link = layout.links.find((l) => l.target === "preview")!;
    expect(link).toMatchObject({ source: "bnpl", color: "preview", cents: 25000 });
    expect(link.label).toBe("Buy Now, Pay Later to This purchase, $250.00");
    // Lighting it up follows the same path rules as a provider.
    const lit = flowPath(layout, { kind: "node", id: "preview" });
    expect(lit.nodes.has("bnpl")).toBe(true);
    expect(lit.nodes.has("provider-afterpay")).toBe(false);
  });

  it("names it in the summary", () => {
    const flow = paycheckFlow(items, SCHEDULE, TODAY, 2, { previewPlanId: "try" });
    expect(flowSummary(flow, TODAY)).toContain("(Afterpay $30.00, this purchase $250.00)");
  });

  it("works when the tried plan is the only one", () => {
    const flow = paycheckFlow([items[1]], SCHEDULE, TODAY, 2, { previewPlanId: "try" });
    expect(flow.byProvider).toEqual([]);
    const layout = flowLayout(flow, TODAY);
    expect(layout.nodes.filter((n) => n.column === 2).map((n) => n.id)).toEqual(["preview", "kept-out"]);
    expect(layout.nodes.find((n) => n.id === "preview")!.y).toBe(0);
  });
});
