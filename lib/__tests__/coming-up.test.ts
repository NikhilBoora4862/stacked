import { describe, expect, it } from "vitest";
import {
  beforePayday,
  comingUp,
  dayHeading,
  installmentLabel,
  nextPaycheckCents,
  paycheckAfterBnpl,
  planProgress,
  progressText,
  type ComingUpGroup,
} from "@/lib/coming-up";
import { demoItems } from "@/lib/demo";
import type {
  Payment,
  PaymentStatus,
  PaySchedule,
  Plan,
  Provider,
} from "@/lib/types";

// The sample data on a Tuesday; the first payday is Friday Dec 4.
const SAMPLE_DAY = "2026-12-01";
const sample = () => demoItems(SAMPLE_DAY);

// Monday Nov 30 2026. Weeks start on Sunday (Nov 29, Dec 6, ...).
const TODAY = "2026-11-30";
const SCHEDULE: PaySchedule = {
  frequency: "biweekly",
  nextPayDate: "2026-12-04",
  netPayCents: 100000,
};

function plan(
  id: string,
  merchant = `Store ${id}`,
  provider: Provider = "afterpay",
): Plan {
  return {
    id,
    provider,
    merchant,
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
  amountCents = 2500,
  status: PaymentStatus = "upcoming",
): Payment {
  return { id: `${planId}-${index}`, planId, dueDate, amountCents, status };
}

/** A compact view of the groups: [kind, date, total, busy, rows]. */
function shape(groups: ComingUpGroup[]) {
  return groups.map((g) => [
    g.kind,
    g.date,
    g.totalCents,
    g.busyWeek,
    g.rows.map((r) => `${r.merchant} ${r.number}/${r.count}`),
  ]);
}

describe("comingUp: the sample data on 2026-12-01", () => {
  it("desktop: overdue first, then whole days up to 4 payments", () => {
    expect(shape(comingUp(sample().items, SAMPLE_DAY))).toEqual([
      ["overdue", "2026-11-25", 3500, false, ["Nike 2/4"]],
      ["day", "2026-12-03", 2249, false, ["Zara 2/4"]],
      ["day", "2026-12-09", 26499, true, ["Best Buy 1/1", "Nike 3/4"]],
    ]);
  });

  it("phone: starts at the first payday, so Dec 3 sits in Before payday", () => {
    const groups = comingUp(sample().items, SAMPLE_DAY, { from: "2026-12-04" });
    expect(shape(groups)).toEqual([
      ["overdue", "2026-11-25", 3500, false, ["Nike 2/4"]],
      ["day", "2026-12-09", 26499, true, ["Best Buy 1/1", "Nike 3/4"]],
      // Same busy week as Dec 9, so only Dec 9 is tagged.
      ["day", "2026-12-12", 1600, false, ["Target 2/4"]],
    ]);
  });

  it("each row carries what Mark paid needs", () => {
    const [overdue] = comingUp(sample().items, SAMPLE_DAY);
    expect(overdue.rows[0]).toMatchObject({
      planId: expect.any(String),
      index: 1,
      provider: "afterpay",
      payment: { dueDate: "2026-11-25", amountCents: 3500 },
    });
  });
});

describe("comingUp: rules", () => {
  it("leaves out paid payments and puts missed ones with the overdue", () => {
    const groups = comingUp(
      [
        {
          plan: plan("a"),
          payments: [
            pay("a", 0, "2026-11-20", 2500, "paid"),
            pay("a", 1, "2026-11-25", 2500, "missed"),
            pay("a", 2, "2026-12-01", 2500, "paid"),
            pay("a", 3, "2026-12-02"),
          ],
        },
      ],
      TODAY,
    );
    expect(shape(groups)).toEqual([
      ["overdue", "2026-11-25", 2500, false, ["Store a 2/4"]],
      ["day", "2026-12-02", 2500, false, ["Store a 4/4"]],
    ]);
  });

  it("the overdue group is dated by its oldest payment and sorted by date, then store", () => {
    const [overdue] = comingUp(
      [
        { plan: plan("b", "Zara"), payments: [pay("b", 0, "2026-11-20")] },
        { plan: plan("a", "Apple"), payments: [pay("a", 0, "2026-11-27")] },
        { plan: plan("c", "Best Buy"), payments: [pay("c", 0, "2026-11-20")] },
      ],
      TODAY,
    );
    expect(overdue.date).toBe("2026-11-20");
    expect(overdue.totalCents).toBe(7500);
    expect(overdue.rows.map((r) => r.merchant)).toEqual([
      "Best Buy",
      "Zara",
      "Apple",
    ]);
  });

  it("shows every overdue payment, even past the limit", () => {
    const groups = comingUp(
      [
        {
          plan: plan("a"),
          payments: [0, 1, 2, 3].map((i) => pay("a", i, `2026-11-2${i}`)),
        },
        { plan: plan("b"), payments: [pay("b", 0, "2026-12-01")] },
      ],
      TODAY,
      { limit: 3 },
    );
    expect(shape(groups).map((g) => g[0])).toEqual(["overdue"]);
    expect(groups[0].rows).toHaveLength(4);
  });

  it("never splits a day, but always shows the first one", () => {
    const busyDay = {
      plan: plan("a"),
      payments: [0, 1, 2].map((i) => pay(`a${i}`, 0, "2026-12-02")),
    };
    const items = [0, 1, 2].map((i) => ({
      plan: plan(`a${i}`),
      payments: [busyDay.payments[i]],
    }));
    items.push({ plan: plan("z"), payments: [pay("z", 0, "2026-12-03")] });
    const groups = comingUp(items, TODAY, { limit: 2 });
    expect(groups).toHaveLength(1);
    expect(groups[0].rows).toHaveLength(3);
  });

  it("counts payments due today as coming up, not overdue", () => {
    const groups = comingUp(
      [{ plan: plan("a"), payments: [pay("a", 0, TODAY)] }],
      TODAY,
    );
    expect(shape(groups)).toEqual([
      ["day", TODAY, 2500, false, ["Store a 1/1"]],
    ]);
  });

  it("tags a busy week even when its other payments come before `from`", () => {
    const groups = comingUp(
      [
        {
          plan: plan("a"),
          payments: [pay("a", 0, "2026-12-07"), pay("a", 1, "2026-12-10")],
        },
      ],
      TODAY,
      { from: "2026-12-08" },
    );
    expect(shape(groups)).toEqual([
      ["day", "2026-12-10", 2500, true, ["Store a 2/2"]],
    ]);
  });

  it("is empty when nothing is owed", () => {
    expect(comingUp([], TODAY)).toEqual([]);
  });
});

describe("dayHeading and installmentLabel", () => {
  it("names the day", () => {
    expect(dayHeading("2026-12-03", SAMPLE_DAY)).toBe("Thursday, Dec 3");
    expect(dayHeading("2026-12-01", SAMPLE_DAY)).toBe("Today, Dec 1");
    expect(dayHeading("2026-12-02", SAMPLE_DAY)).toBe("Tomorrow, Dec 2");
    expect(dayHeading("2027-01-04", SAMPLE_DAY)).toBe("Monday, Jan 4, 2027");
  });

  it("names the installment, long or short", () => {
    expect(installmentLabel({ number: 2, count: 4 })).toBe("payment 2 of 4");
    expect(installmentLabel({ number: 2, count: 4 }, "short")).toBe("2 of 4");
    expect(installmentLabel({ number: 1, count: 1 })).toBe("single payment");
    expect(installmentLabel({ number: 1, count: 1 }, "short")).toBe(
      "single payment",
    );
  });
});

describe("planProgress", () => {
  it("the sample: active plans, most left first", () => {
    expect(
      planProgress(sample().items, SAMPLE_DAY).map((p) => [
        p.merchant,
        p.paidCount,
        p.count,
        p.lateCount,
        p.leftCents,
      ]),
    ).toEqual([
      ["Apple", 1, 12, 0, 128969],
      ["Best Buy", 0, 1, 0, 22999],
      ["Nike", 1, 4, 1, 10500],
      ["Zara", 1, 4, 0, 6747],
      ["Target", 1, 4, 0, 4800],
    ]);
  });

  it("leaves out paid-off plans, counts missed as late, breaks ties by store", () => {
    const rows = planProgress(
      [
        {
          plan: plan("done", "Done"),
          payments: [0, 1, 2, 3].map((i) =>
            pay("done", i, `2026-11-0${i + 1}`, 2500, "paid"),
          ),
        },
        {
          plan: plan("b", "Beta"),
          payments: [
            pay("b", 0, "2026-11-01", 2500, "paid"),
            pay("b", 1, "2026-12-15", 2500, "missed"),
            pay("b", 2, "2026-11-28"),
          ],
        },
        {
          plan: plan("a", "Alpha"),
          payments: [pay("a", 0, "2026-12-15", 5000)],
        },
      ],
      TODAY,
    );
    expect(
      rows.map((r) => [
        r.merchant,
        r.paidCount,
        r.count,
        r.lateCount,
        r.leftCents,
      ]),
    ).toEqual([
      ["Alpha", 0, 1, 0, 5000],
      ["Beta", 1, 3, 2, 5000],
    ]);
  });

  it("keeps a plan that was paid off while showing, when asked", () => {
    const items = [
      {
        plan: plan("done", "Done"),
        payments: [0, 1].map((i) =>
          pay("done", i, `2026-11-0${i + 1}`, 2500, "paid"),
        ),
      },
    ];
    expect(planProgress(items, TODAY)).toEqual([]);
    const [kept] = planProgress(items, TODAY, new Set(["done"]));
    expect([kept.paidCount, kept.count, kept.leftCents]).toEqual([2, 2, 0]);
    expect(progressText(kept)).toBe("Paid off");
  });
});

describe("progressText", () => {
  it("adds late payments when there are any", () => {
    expect(progressText({ paidCount: 1, count: 12, lateCount: 0 })).toBe(
      "1 of 12 paid",
    );
    expect(progressText({ paidCount: 1, count: 4, lateCount: 1 })).toBe(
      "1 of 4 paid, 1 late",
    );
  });
});

describe("beforePayday", () => {
  it("the sample: Zara on Thursday, then payday Friday", () => {
    const { items, paySchedule } = sample();
    expect(beforePayday(items, paySchedule, SAMPLE_DAY)).toEqual({
      payDate: "2026-12-04",
      count: 1,
      totalCents: 2249,
      sentence: "1 payment, then you're paid Friday",
    });
  });

  it("with nothing due, or payday further out, or today", () => {
    expect(beforePayday([], SCHEDULE, TODAY).sentence).toBe(
      "Nothing due before you're paid Friday",
    );
    expect(
      beforePayday(
        [
          {
            plan: plan("a"),
            payments: [pay("a", 0, "2026-11-30"), pay("a", 1, "2026-12-01")],
          },
        ],
        { ...SCHEDULE, nextPayDate: "2026-12-11" },
        TODAY,
      ).sentence,
    ).toBe("2 payments, then you're paid on Dec 11");
    expect(
      beforePayday([], { ...SCHEDULE, nextPayDate: TODAY }, TODAY).sentence,
    ).toBe("You're paid today");
  });
});

describe("paycheckAfterBnpl", () => {
  it("the sample: what's left of Friday's check", () => {
    const { items, paySchedule } = sample();
    expect(paycheckAfterBnpl(items, paySchedule, SAMPLE_DAY)).toEqual({
      label: "Friday's paycheck, after BNPL",
      amount: "$811.52 left",
      short: false,
    });
  });

  it("says how short a check is", () => {
    const result = paycheckAfterBnpl(
      [{ plan: plan("a"), payments: [pay("a", 0, "2026-12-20", 130000)] }],
      { ...SCHEDULE, nextPayDate: "2026-12-18" },
      TODAY,
    );
    expect(result).toEqual({
      label: "Your Dec 18 paycheck, after BNPL",
      amount: "$300.00 short",
      short: true,
    });
  });
});

describe("nextPaycheckCents", () => {
  it("is what the next paycheck's window has to cover, and drops when paid", () => {
    const { items, paySchedule } = sample();
    const all = items.flatMap((i) => i.payments);
    const cents = nextPaycheckCents(items, paySchedule, SAMPLE_DAY);
    expect(cents).toBeGreaterThan(0);
    expect(cents).toBeLessThanOrEqual(
      all.filter((p) => p.status !== "paid").reduce((s, p) => s + p.amountCents, 0),
    );
    const paidAll = items.map((i) => ({
      ...i,
      payments: i.payments.map((p) => ({ ...p, status: "paid" as const })),
    }));
    expect(nextPaycheckCents(paidAll, paySchedule, SAMPLE_DAY)).toBe(0);
  });
});
