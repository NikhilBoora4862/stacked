import { describe, expect, it } from "vitest";
import { buildDashboard } from "@/lib/dashboard";
import {
  buildPaycheckView,
  commitmentLevel,
  commitmentWarning,
  halfPayMarkerPercent,
  PAYCHECK_COUNT,
} from "@/lib/paycheck";
import type { Payment, PaySchedule, PaymentStatus, Plan } from "@/lib/types";

// Monday. Next payday Friday Dec 4.
const TODAY = "2026-11-30";
const schedule: PaySchedule = {
  frequency: "biweekly",
  nextPayDate: "2026-12-04",
  netPayCents: 100000,
};

function plan(id: string, overrides: Partial<Plan> = {}): Plan {
  return {
    id,
    provider: "afterpay",
    merchant: `Store ${id}`,
    purchaseCents: 10000,
    planType: "pay_in_4",
    startDate: "2026-11-01",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    createdAt: "2026-11-01T12:00:00.000Z",
    ...overrides,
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

describe("commitmentLevel", () => {
  it.each([
    [0, "ok"],
    [49.99, "ok"],
    [50, "high"],
    [99.99, "high"],
    [100, "over"],
    [250, "over"],
  ])("%d%% → %s", (pct, level) => {
    expect(commitmentLevel(pct)).toBe(level);
  });
});

describe("buildPaycheckView", () => {
  it("returns 6 empty paychecks with no plans", () => {
    const v = buildPaycheckView([], schedule, TODAY);
    expect(v.paychecks).toHaveLength(PAYCHECK_COUNT);
    expect(v.paychecks[0]).toMatchObject({
      payDate: "2026-12-04",
      nextPayDate: "2026-12-18",
      windowEndDate: "2026-12-17",
      committedCents: 0,
      remainingCents: 100000,
      netPayCents: 100000,
      level: "ok",
    });
    expect(v.dueBeforePayday).toEqual([]);
    expect(v.dueBeforePaydayCents).toBe(0);
  });

  it("splits overdue, pre-payday and in-window payments", () => {
    const items = [
      {
        plan: plan("a", { merchant: "Nike" }),
        payments: [
          pay("a", 0, "2026-11-20", 20000, "missed"), // overdue → check 1
          pay("a", 1, "2026-12-02", 5000), // before payday → separate
          pay("a", 2, "2026-12-04", 40000), // on payday → check 1
        ],
      },
      {
        plan: plan("b", { merchant: "Zara", provider: "klarna" }),
        payments: [pay("b", 0, "2026-12-18", 70000)], // payday 2 → check 2
      },
    ];
    const v = buildPaycheckView(items, schedule, TODAY);
    expect(v.paychecks[0]).toMatchObject({
      committedCents: 60000,
      overdueCents: 20000,
      percentOfPay: 60,
      remainingCents: 40000,
      level: "high",
    });
    expect(v.paychecks[1]).toMatchObject({
      payDate: "2026-12-18",
      committedCents: 70000,
      overdueCents: 0,
      level: "high",
    });
    expect(v.dueBeforePayday).toEqual([
      {
        payment: items[0].payments[1],
        planId: "a",
        merchant: "Nike",
        provider: "afterpay",
      },
    ]);
    expect(v.dueBeforePaydayCents).toBe(5000);
  });

  it("flags an over-committed check", () => {
    const items = [
      { plan: plan("a"), payments: [pay("a", 0, "2026-12-05", 125000)] },
    ];
    const [first] = buildPaycheckView(items, schedule, TODAY).paychecks;
    expect(first.level).toBe("over");
    expect(first.remainingCents).toBe(-25000);
    // Over the check: the one segment fills the bar.
    expect(first.byProvider).toEqual([
      { provider: "afterpay", cents: 125000, widthPercent: 100 },
    ]);
  });

  it("splits each check's bar by provider, adding up to the cent", () => {
    const items = [
      {
        plan: plan("a", { provider: "afterpay" }),
        payments: [
          pay("a", 0, "2026-11-20", 20001, "missed"), // overdue → check 1
          pay("a", 1, "2026-12-02", 5000), // before payday → no check
          pay("a", 2, "2026-12-05", 10000),
          pay("a", 3, "2026-12-06", 9999, "paid"), // paid → left out
        ],
      },
      {
        plan: plan("b", { provider: "klarna" }),
        payments: [pay("b", 0, "2026-12-10", 30000)],
      },
      {
        plan: plan("c", { provider: "zip" }),
        payments: [pay("c", 0, "2026-12-10", 30000), pay("c", 1, "2026-12-18", 2500)],
      },
    ];
    const v = buildPaycheckView(items, schedule, TODAY);
    const [one, two, three] = v.paychecks;
    // Largest first; the klarna/zip tie keeps the PROVIDERS order.
    expect(one.byProvider.map((s) => [s.provider, s.cents])).toEqual([
      ["afterpay", 30001],
      ["klarna", 30000],
      ["zip", 30000],
    ]);
    expect(one.byProvider.reduce((s, x) => s + x.cents, 0)).toBe(
      one.committedCents,
    );
    // Widths are shares of take-home ($1,000), so they add up to the %.
    expect(
      one.byProvider.reduce((s, x) => s + x.widthPercent, 0),
    ).toBeCloseTo(one.percentOfPay, 10);
    // Overdue only counts on the first check.
    expect(two.byProvider).toEqual([
      { provider: "zip", cents: 2500, widthPercent: 2.5 },
    ]);
    expect(three.byProvider).toEqual([]);
  });
});

describe("buildDashboard nextPaycheck", () => {
  const items = [
    {
      plan: plan("a"),
      payments: [
        pay("a", 0, "2026-11-25", 1000, "missed"),
        pay("a", 1, "2026-12-10", 2000),
      ],
    },
  ];

  it("is undefined without a pay schedule", () => {
    expect(buildDashboard(items, TODAY).nextPaycheck).toBeUndefined();
    expect(buildDashboard(items, TODAY, null).nextPaycheck).toBeUndefined();
  });

  it("matches the first paycheck on the paycheck view", () => {
    const d = buildDashboard(items, TODAY, schedule);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { level, netPayCents, windowEndDate, byProvider, halfPayMarkerPercent: marker, ...first } = buildPaycheckView(
      items,
      schedule,
      TODAY,
    ).paychecks[0];
    expect(level).toBe("ok");
    expect(marker).toBeUndefined();
    expect(netPayCents).toBe(100000);
    expect(windowEndDate).toBe("2026-12-17");
    expect(first).toMatchObject(d.nextPaycheck!);
    expect(d.nextPaycheck).toMatchObject({
      committedCents: 3000,
      overdueCents: 1000,
      percentOfPay: 3,
    });
  });
});

describe("commitment warning", () => {
  it("is amber with a note from 50%, red over 100%, plain below", () => {
    expect(commitmentWarning("ok")).toEqual({ tone: null, note: null });
    expect(commitmentWarning("high")).toEqual({ tone: "amber", note: "50% or more" });
    expect(commitmentWarning("over")).toEqual({ tone: "red", note: null });
    expect(commitmentWarning(commitmentLevel(49.99)).tone).toBeNull();
    expect(commitmentWarning(commitmentLevel(50)).note).toBe("50% or more");
    expect(commitmentWarning(commitmentLevel(100)).tone).toBe("red");
  });

  it("marks half of take-home on the bar, moving left once over", () => {
    expect(halfPayMarkerPercent(60000, 100000)).toBe(50);
    expect(halfPayMarkerPercent(100000, 100000)).toBe(50);
    expect(halfPayMarkerPercent(125000, 100000)).toBe(40);
    expect(halfPayMarkerPercent(1000, 0)).toBeUndefined();
  });

  it("shows the marker on the view only from 50%", () => {
    const at = (cents: number) =>
      buildPaycheckView(
        [{ plan: plan("a"), payments: [pay("a", 0, "2026-12-05", cents)] }],
        schedule,
        TODAY,
      ).paychecks[0];
    expect(at(49999).halfPayMarkerPercent).toBeUndefined();
    expect(at(50000)).toMatchObject({ level: "high", halfPayMarkerPercent: 50 });
    expect(at(200000)).toMatchObject({ level: "over", halfPayMarkerPercent: 25 });
    // The marker sits exactly where the segments reach half of take-home.
    const over = at(200000);
    expect(over.byProvider[0].widthPercent).toBe(100);
  });
});
