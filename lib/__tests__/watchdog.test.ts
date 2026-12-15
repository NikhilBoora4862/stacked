import { describe, expect, it } from "vitest";
import { addDaysISO, addMonthsISO } from "@/lib/dates";
import { normalizeMerchant } from "@/lib/merchants";
import { paymentsForPlan } from "@/lib/plan-payments";
import { transactionId, type RowKind, type StatementTransaction } from "@/lib/statement";
import type { Plan, Subscription } from "@/lib/types";
import {
  buildReport,
  dayNumber,
  findBnpl,
  findDuplicates,
  findFees,
  findRecurring,
  findSmallUnknown,
  findTrials,
  findUnusual,
  findingCount,
  medianWithout,
  monthlyEquivalent,
  planPrefill,
  priceHike,
  reportSummary,
  SECTION_TITLES,
  subscriptionPrefill,
  trialPrefill,
  untrackedId,
  withinTenPercent,
  type BnplItem,
  type WatchdogInput,
} from "@/lib/watchdog";

/*
 * Every transaction here is made up. Today is Dec 15, 2026; the
 * statements run to Dec 12.
 */

const TODAY = "2026-12-15";
let seq = 0;

function tx(date: string, cents: number, description: string, kind: RowKind = "charge"): StatementTransaction {
  const m = normalizeMerchant(description);
  return {
    id: transactionId(date, cents, description, "test", seq++),
    date,
    description,
    amountCents: cents,
    kind,
    merchant: m.name,
    merchantKey: m.key,
    account: "test",
  };
}

/** `n` charges `months` apart (or `days` apart), ending on `last`. */
function series(description: string, cents: number | number[], n: number, last: string, every: { months?: number; days?: number }) {
  return Array.from({ length: n }, (_, i) => {
    const back = n - 1 - i;
    const date = every.months ? addMonthsISO(last, -every.months * back) : addDaysISO(last, -(every.days ?? 0) * back);
    return tx(date, Array.isArray(cents) ? cents[i] : cents, description);
  });
}

/** Statements that run to Dec 12 even when the series under test ends earlier. */
const endMarker = () => tx("2026-12-12", 512, "SQ *CORNER BAKERY");

function sub(name: string, priceCents = 1549): Subscription {
  return {
    id: `sub-${name}`,
    name,
    priceCents,
    cycle: "monthly",
    nextRenewal: "2027-01-01",
    status: "active",
    isTrial: false,
    category: "streaming",
    priceHistory: [{ date: "2026-01-01", priceCents }],
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

function input(transactions: StatementTransaction[], extra: Partial<WatchdogInput> = {}): WatchdogInput {
  return { transactions, subscriptions: [], plans: [], dismissed: [], today: TODAY, ...extra };
}

describe("helpers", () => {
  it("withinTenPercent", () => {
    expect(withinTenPercent(1000, 1100)).toBe(true);
    expect(withinTenPercent(1000, 1112)).toBe(false);
    expect(withinTenPercent(1549, 1549)).toBe(true);
  });

  it("monthlyEquivalent", () => {
    expect(monthlyEquivalent(1000, "weekly")).toBe(4333);
    expect(monthlyEquivalent(1000, "biweekly")).toBe(2167);
    expect(monthlyEquivalent(1549, "monthly")).toBe(1549);
    expect(monthlyEquivalent(3000, "quarterly")).toBe(1000);
    expect(monthlyEquivalent(9900, "yearly")).toBe(825);
  });

  it("dayNumber counts calendar days, across DST and leap days", () => {
    expect(dayNumber("2026-03-09") - dayNumber("2026-03-08")).toBe(1);
    expect(dayNumber("2026-11-02") - dayNumber("2026-11-01")).toBe(1);
    expect(dayNumber("2028-03-01") - dayNumber("2028-02-28")).toBe(2);
  });

  it("medianWithout", () => {
    expect(medianWithout([1, 2, 3, 100], 100)).toBe(2);
    expect(medianWithout([1, 2, 3, 100], 1)).toBe(3);
    expect(medianWithout([2, 4, 6, 8, 10], 6)).toBe(6);
    expect(medianWithout([5, 5, 5], 5)).toBe(5);
  });
});

describe("findRecurring", () => {
  it("finds a monthly charge, its next date and how sure it is", () => {
    const [r] = findRecurring(series("NETFLIX.COM", 1549, 4, "2026-12-08", { months: 1 }));
    expect(r).toMatchObject({
      merchant: "Netflix",
      cadence: "monthly",
      latestCents: 1549,
      latestDate: "2026-12-08",
      nextExpected: "2027-01-08",
      confidence: "high",
      active: true,
    });
    expect(r.charges.map((c) => c.date)).toEqual(["2026-09-08", "2026-10-08", "2026-11-08", "2026-12-08"]);
  });

  it("a charge on the 31st that lands on the 28th or 30th in short months", () => {
    const ts = ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"].map((d) => tx(d, 999, "SPOTIFY USA"));
    const [r] = findRecurring(ts);
    expect(r.cadence).toBe("monthly");
    expect(r.charges).toHaveLength(4);
    expect(r.confidence).toBe("high");
  });

  it("allows ±4 days around a month, and no more", () => {
    const loose = ["2026-08-05", "2026-09-09", "2026-10-06", "2026-11-02"].map((d) => tx(d, 999, "SPOTIFY USA"));
    const [r] = findRecurring(loose);
    expect(r).toMatchObject({ cadence: "monthly", confidence: "medium" });
    const tooLoose = ["2026-08-05", "2026-09-10", "2026-10-05", "2026-11-11"].map((d) => tx(d, 999, "SPOTIFY USA"));
    expect(findRecurring(tooLoose)).toEqual([]);
  });

  it("weekly, every 2 weeks, every 3 months and yearly", () => {
    const weekly = findRecurring(series("SQ *FARM BOX", 2500, 5, "2026-12-10", { days: 7 }));
    expect(weekly.map((r) => r.cadence)).toEqual(["weekly"]);
    const biweekly = findRecurring(series("SQ *CLEANING CO", 8000, 4, "2026-12-10", { days: 14 }));
    expect(biweekly.map((r) => r.cadence)).toEqual(["biweekly"]);
    const quarterly = findRecurring(series("SQ *PEST CONTROL", 12000, 3, "2026-12-01", { months: 3 }));
    expect(quarterly.map((r) => r.cadence)).toEqual(["quarterly"]);
    const yearly = findRecurring(series("SQ *DOMAIN NAME", 1500, 2, "2026-11-20", { months: 12 }));
    expect(yearly.map((r) => [r.cadence, r.confidence])).toEqual([["yearly", "medium"]]);
  });

  it("needs 3 charges (2 for yearly)", () => {
    expect(findRecurring(series("NETFLIX.COM", 1549, 2, "2026-12-08", { months: 1 }))).toEqual([]);
    expect(findRecurring(series("SQ *FARM BOX", 2500, 2, "2026-12-10", { days: 7 }))).toEqual([]);
    // Two yearly charges at different prices: found, but low confidence.
    const [r] = findRecurring([tx("2025-11-20", 1500, "SQ *DOMAIN NAME"), tx("2026-11-20", 1600, "SQ *DOMAIN NAME")]);
    expect(r).toMatchObject({ cadence: "yearly", confidence: "low" });
  });

  it("keeps amounts within 10%, and allows one step up in price", () => {
    const taxed = findRecurring(series("SQ *GYM", [4000, 4150, 4080, 4200], 4, "2026-12-01", { months: 1 }));
    expect(taxed).toHaveLength(1);
    const random = findRecurring(series("SQ *GROCER", [4000, 7000, 2500, 6200], 4, "2026-12-01", { months: 1 }));
    expect(random).toEqual([]);
    const stepped = findRecurring(series("NETFLIX.COM", [1549, 1549, 1549, 1799, 1799], 5, "2026-12-08", { months: 1 }));
    expect(stepped).toHaveLength(1);
    expect(stepped[0].charges.map((c) => c.amountCents)).toEqual([1549, 1549, 1549, 1799, 1799]);
  });

  it("finds two subscriptions from one merchant at different prices", () => {
    const ts = [...series("APPLE.COM/BILL", 299, 4, "2026-12-03", { months: 1 }), ...series("APPLE.COM/BILL", 1099, 4, "2026-12-09", { months: 1 })];
    const found = findRecurring(ts);
    expect(found.map((r) => [r.merchant, r.latestCents]).sort()).toEqual([
      ["Apple", 1099],
      ["Apple", 299],
    ]);
  });

  it("isn't thrown off by a double charge in the middle", () => {
    const ts = [...series("NETFLIX.COM", 1549, 4, "2026-12-08", { months: 1 }), tx("2026-10-09", 1549, "NETFLIX.COM")];
    const [r] = findRecurring(ts);
    expect(r.charges).toHaveLength(4);
  });

  it("marks a series that stopped as not active", () => {
    const ts = [...series("HULU 877-8244858", 1799, 4, "2026-08-03", { months: 1 }), endMarker()];
    const [r] = findRecurring(ts);
    expect(r).toMatchObject({ merchant: "Hulu", active: false, nextExpected: "2026-09-03" });
  });

  it("leaves out fees, plan installments, refunds and $0 rows", () => {
    const ts = [
      ...series("INTEREST CHARGE ON PURCHASES", 317, 4, "2026-12-01", { months: 1 }),
      ...series("AFTERPAY *NIKE", 3500, 4, "2026-12-01", { days: 14 }),
      ...["2026-09-01", "2026-10-01", "2026-11-01"].map((d) => tx(d, -1549, "NETFLIX.COM", "refund")),
    ];
    expect(findRecurring(ts)).toEqual([]);
  });
});

describe("price hikes", () => {
  it("the latest price above the one before, by $0.50 and 3% or more", () => {
    const [r] = findRecurring(series("SPOTIFY USA", [1099, 1099, 1099, 1199], 4, "2026-12-01", { months: 1 }));
    expect(priceHike(r)).toEqual({
      merchant: "Spotify",
      merchantKey: "spotify",
      cadence: "monthly",
      oldCents: 1099,
      newCents: 1199,
      changedOn: "2026-12-01",
      addedPerYearCents: 1200,
    });
  });

  it("dates the change from the first charge at the new price", () => {
    const [r] = findRecurring(series("NETFLIX.COM", [1549, 1549, 1549, 1799, 1799], 5, "2026-12-08", { months: 1 }));
    expect(priceHike(r)).toMatchObject({ oldCents: 1549, newCents: 1799, changedOn: "2026-11-08", addedPerYearCents: 3000 });
  });

  it("not for a rise under $0.50 or under 3%", () => {
    const [small] = findRecurring(series("SQ *GYM", [1000, 1000, 1000, 1029], 4, "2026-12-01", { months: 1 }));
    expect(priceHike(small)).toBeNull();
    const [slight] = findRecurring(series("SQ *GYM", [5000, 5000, 5000, 5100], 4, "2026-12-01", { months: 1 }));
    expect(priceHike(slight)).toBeNull();
    const [exact] = findRecurring(series("SQ *GYM", [1700, 1700, 1700, 1751], 4, "2026-12-01", { months: 1 }));
    expect(priceHike(exact)).toMatchObject({ oldCents: 1700, newCents: 1751 });
  });

  it("not for a bill that moves a little every month, or a price that went down", () => {
    const [bill] = findRecurring(series("SQ *UTILITY CO", [5210, 5530, 5080, 5300], 4, "2026-12-01", { months: 1 }));
    expect(bill).toBeDefined();
    expect(priceHike(bill)).toBeNull();
    const [down] = findRecurring(series("SQ *GYM", [1199, 1199, 1199, 1099], 4, "2026-12-01", { months: 1 }));
    expect(priceHike(down)).toBeNull();
  });

  it("yearly: one charge at the old price is enough", () => {
    const [r] = findRecurring([tx("2025-11-20", 9900, "AMZN Prime*AB12"), tx("2026-11-20", 13900, "AMZN Prime*CD34")]);
    expect(priceHike(r)).toMatchObject({ oldCents: 9900, newCents: 13900, addedPerYearCents: 4000 });
  });

  it("weekly and every 2 weeks count 52 and 26 a year", () => {
    const [w] = findRecurring(series("SQ *FARM BOX", [2500, 2500, 2500, 2600], 4, "2026-12-10", { days: 7 }));
    expect(priceHike(w)?.addedPerYearCents).toBe(5200);
    const [b] = findRecurring(series("SQ *CLEANING CO", [8000, 8000, 8000, 8400], 4, "2026-12-10", { days: 14 }));
    expect(priceHike(b)?.addedPerYearCents).toBe(10400);
  });
});

describe("trials that turned into charges", () => {
  it("$1.00 or less, then full price 3 to 35 days later", () => {
    for (const [cents, days] of [
      [0, 7],
      [100, 3],
      [99, 35],
    ]) {
      const ts = [tx("2026-11-01", cents, "SQ *MEAL KIT SHOP"), tx(addDaysISO("2026-11-01", days), 5999, "SQ *MEAL KIT SHOP")];
      const [t] = findTrials(ts, []);
      expect(t, `${cents} then ${days} days`).toMatchObject({ merchant: "Meal Kit Shop", days, trial: { amountCents: cents }, charge: { amountCents: 5999 } });
    }
  });

  it("not when the gap is under 3 or over 35 days, or the first charge is over $1.00", () => {
    const case_ = (cents: number, days: number) => findTrials([tx("2026-11-01", cents, "SQ *MEAL KIT SHOP"), tx(addDaysISO("2026-11-01", days), 5999, "SQ *MEAL KIT SHOP")], []);
    expect(case_(100, 2)).toEqual([]);
    expect(case_(100, 36)).toEqual([]);
    expect(case_(101, 7)).toEqual([]);
  });

  it("only from the first charge at that merchant, so a cheap add-on isn't a trial every month", () => {
    const ts = [tx("2026-09-01", 1099, "APPLE.COM/BILL"), tx("2026-10-03", 99, "APPLE.COM/BILL"), tx("2026-10-10", 1099, "APPLE.COM/BILL")];
    expect(findTrials(ts, [])).toEqual([]);
  });

  it("says how often it has charged since, when that's recurring", () => {
    const ts = [tx("2026-08-25", 100, "DUOLINGO"), ...series("DUOLINGO", 1299, 4, "2026-12-01", { months: 1 })];
    const [t] = findTrials(ts, findRecurring(ts));
    expect(t).toMatchObject({ merchant: "Duolingo", cadence: "monthly", days: 7 });
  });
});

describe("worth a look", () => {
  it("exact duplicates: same merchant and amount within 2 days", () => {
    const ts = [tx("2026-11-28", 450, "SQ *COFFEE CART"), tx("2026-11-28", 450, "SQ *COFFEE CART"), tx("2026-12-01", 1999, "SQ *BOOK SHOP"), tx("2026-12-03", 1999, "SQ *BOOK SHOP")];
    const found = findDuplicates(ts);
    expect(found.map((f) => [f.merchant, f.kind === "duplicate" && f.charges.length])).toEqual([
      ["Coffee Cart", 2],
      ["Book Shop", 2],
    ]);
    expect(findDuplicates([tx("2026-12-01", 1999, "SQ *BOOK SHOP"), tx("2026-12-04", 1999, "SQ *BOOK SHOP")])).toEqual([]);
    expect(findDuplicates([tx("2026-12-01", 1999, "SQ *BOOK SHOP"), tx("2026-12-01", 2099, "SQ *BOOK SHOP")])).toEqual([]);
  });

  it("three in a row are one finding", () => {
    const ts = [0, 1, 2].map((d) => tx(addDaysISO("2026-12-01", d), 1200, "SQ *CAR WASH"));
    const found = findDuplicates(ts);
    expect(found).toHaveLength(1);
    expect(found[0].kind === "duplicate" && found[0].charges).toHaveLength(3);
  });

  it("an amount more than twice the merchant's usual", () => {
    const ts = [...["2026-09-02", "2026-10-02", "2026-11-02"].map((d) => tx(d, 2500, "SQ *CORNER BAKERY")), tx("2026-12-02", 8000, "SQ *CORNER BAKERY")];
    const found = findUnusual(ts);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ kind: "unusual", usualCents: 2500, charge: { amountCents: 8000 } });
    // Twice exactly isn't more than twice; and three charges aren't enough history.
    expect(findUnusual([...ts.slice(0, 3), tx("2026-12-02", 5000, "SQ *CORNER BAKERY")])).toEqual([]);
    expect(findUnusual([...ts.slice(0, 2), tx("2026-12-02", 8000, "SQ *CORNER BAKERY")])).toEqual([]);
  });

  it("not for a few dollars over a small usual", () => {
    const ts = [...["2026-09-02", "2026-10-02", "2026-11-02"].map((d) => tx(d, 300, "SQ *COFFEE CART")), tx("2026-12-02", 700, "SQ *COFFEE CART")];
    expect(findUnusual(ts)).toEqual([]);
  });

  it("a small charge ($0.01 to $1.99) from a merchant seen only once", () => {
    expect(findSmallUnknown([tx("2026-12-05", 1, "SQ *XQ7 DIGITAL")], new Set())).toHaveLength(1);
    expect(findSmallUnknown([tx("2026-12-05", 199, "SQ *XQ7 DIGITAL")], new Set())).toHaveLength(1);
    expect(findSmallUnknown([tx("2026-12-05", 200, "SQ *XQ7 DIGITAL")], new Set())).toEqual([]);
    expect(findSmallUnknown([tx("2026-12-05", 0, "SQ *XQ7 DIGITAL")], new Set())).toEqual([]);
    expect(findSmallUnknown([tx("2026-12-05", 150, "SQ *XQ7 DIGITAL"), tx("2026-12-06", 150, "SQ *XQ7 DIGITAL")], new Set())).toEqual([]);
    const trial = tx("2026-12-05", 100, "SQ *XQ7 DIGITAL");
    expect(findSmallUnknown([trial], new Set([trial.id]))).toEqual([]);
  });

  it("fees: overdraft, late, interest and foreign transaction", () => {
    const ts = [
      tx("2026-11-30", 3500, "OVERDRAFT FEE FOR A TRANSACTION"),
      tx("2026-11-02", 2900, "LATE FEE"),
      tx("2026-11-16", 317, "INTEREST CHARGE ON PURCHASES"),
      tx("2026-11-03", 120, "FOREIGN TRANSACTION FEE"),
      tx("2026-11-04", 120, "NETFLIX.COM"),
    ];
    expect(findFees(ts).map((f) => f.kind === "fee" && [f.fee, f.merchant])).toEqual([
      ["overdraft", "Overdraft fee"],
      ["late", "Late fee"],
      ["interest", "Interest charge"],
      ["foreign", "Foreign transaction fee"],
    ]);
  });
});

describe("Buy Now, Pay Later", () => {
  const nike: Plan = {
    id: "plan-nike",
    provider: "afterpay",
    merchant: "Nike",
    purchaseCents: 14000,
    planType: "pay_in_4",
    startDate: "2026-11-13",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    createdAt: "2026-11-13T00:00:00.000Z",
  };
  const plans = (paid: number[] = []) => [
    {
      plan: nike,
      payments: paymentsForPlan(
        nike,
        paid.map((index) => ({ planId: nike.id, index, status: "paid" as const, paidAt: "2026-11-13" })),
      ),
    },
  ];

  it("matches a charge to an installment: amount within $0.01, date within 3 days", () => {
    const found = findBnpl([tx("2026-11-30", 3501, "AFTERPAY *NIKE")], plans());
    expect(found).toEqual([
      expect.objectContaining({ kind: "matched", provider: "afterpay", planId: "plan-nike", index: 1, merchant: "Nike", dueDate: "2026-11-27", installmentCount: 4 }),
    ]);
  });

  it("leaves out an installment already marked paid", () => {
    expect(findBnpl([tx("2026-11-13", 3500, "AFTERPAY *NIKE")], plans([0]))).toEqual([]);
  });

  it("doesn't match off by 2 cents, 4 days, or another provider", () => {
    for (const t of [tx("2026-11-27", 3502, "AFTERPAY *NIKE"), tx("2026-12-01", 3500, "AFTERPAY *NIKE"), tx("2026-11-27", 3500, "KLARNA* NIKE")]) {
      const [item] = findBnpl([t], plans());
      expect(item.kind, t.description + t.date + t.amountCents).toBe("unmatched");
    }
  });

  it("each installment matches one charge only", () => {
    const found = findBnpl([tx("2026-11-27", 3500, "AFTERPAY *NIKE"), tx("2026-11-28", 3500, "AFTERPAY *NIKE")], plans());
    expect(found.map((f) => f.kind).sort()).toEqual(["matched", "unmatched"]);
  });

  it("groups charges no plan matches into one plan to add, and fills Add plan", () => {
    const ts = ["2026-10-31", "2026-11-14", "2026-11-28"].map((d) => tx(d, 2500, "KLARNA* NIKE"));
    const found = findBnpl(ts, []);
    expect(found).toHaveLength(1);
    const item = found[0] as Extract<BnplItem, { kind: "unmatched" }>;
    expect(item).toMatchObject({ provider: "klarna", store: "Nike", amountCents: 2500 });
    expect(item.charges).toHaveLength(3);
    expect(planPrefill(item, TODAY)).toMatchObject({
      provider: "klarna",
      merchant: "Nike",
      amount: "100.00",
      planType: "pay_in_4",
      startDate: "2026-10-31",
      firstPaymentAtPurchase: true,
    });
  });

  it("an Affirm plan is monthly, its purchase a month before the first charge", () => {
    const [item] = findBnpl([tx("2026-11-20", 6250, "AFFIRM * PAY 4ZB8")], []) as Extract<BnplItem, { kind: "unmatched" }>[];
    expect(planPrefill(item, TODAY)).toMatchObject({ provider: "affirm", planType: "monthly", amount: "750.00", startDate: "2026-10-20", merchant: "" });
  });
});

describe("the report", () => {
  const statements = () => [
    // Tracked (typed in as "Netflix Premium"), and its price went up.
    ...series("NETFLIX.COM", [1549, 1549, 1549, 1799], 4, "2026-12-08", { months: 1 }),
    // Not tracked.
    ...series("SPOTIFY USA", 1199, 4, "2026-12-01", { months: 1 }),
    ...series("SQ *FARM BOX", 2500, 4, "2026-12-10", { days: 7 }),
    // Stopped in August: not shown.
    ...series("HULU 877-8244858", 1799, 4, "2026-08-03", { months: 1 }),
    // A trial.
    tx("2026-11-01", 100, "SQ *MEAL KIT SHOP"),
    tx("2026-11-15", 5999, "SQ *MEAL KIT SHOP"),
    // Worth a look.
    tx("2026-11-28", 450, "SQ *COFFEE CART"),
    tx("2026-11-28", 450, "SQ *COFFEE CART"),
    tx("2026-12-05", 99, "SQ *XQ7 DIGITAL"),
    tx("2026-11-30", 3500, "OVERDRAFT FEE"),
    // A plan installment, no plan.
    tx("2026-11-20", 3125, "AFTERPAY *ADIDAS"),
    // Set aside: never findings.
    tx("2026-11-20", -25000, "PAYMENT THANK YOU", "payment"),
    tx("2026-11-21", 4000, "ZELLE TO FRIEND", "transfer"),
    tx("2026-12-12", 2210, "SQ *CORNER BAKERY", "pending"),
  ];

  it("puts each finding in its section", () => {
    const r = buildReport(input(statements(), { subscriptions: [sub("Netflix Premium")] }));
    expect(r.untracked.map((f) => f.title)).toEqual(["Farm Box", "Spotify"]);
    expect(r.hikes.map((f) => [f.title, f.data.tracked])).toEqual([["Netflix", true]]);
    expect(r.trials.map((f) => f.title)).toEqual(["Meal Kit Shop"]);
    expect(r.look.map((f) => [f.data.kind, f.title])).toEqual([
      ["small-unknown", "Xq7 Digital"],
      ["fee", "Overdraft fee"],
      ["duplicate", "Coffee Cart"],
    ]);
    expect(r.bnpl.map((f) => f.title)).toEqual(["Afterpay, Adidas"]);
    expect(findingCount(r)).toBe(8);
    expect(r.from).toBe("2026-05-03");
    expect(r.to).toBe("2026-12-12");
  });

  it("the summary line", () => {
    const r = buildReport(input(statements(), { subscriptions: [sub("Netflix Premium")] }));
    // Spotify $11.99 + Farm Box $25 a week ($108.33 a month).
    expect(r.untrackedMonthlyCents).toBe(1199 + 10833);
    expect(r.hikesYearlyCents).toBe(3000);
    expect(reportSummary(r)).toBe("2 subscriptions you aren't tracking, $120.32 a month. Price hike adds $30.00 a year.");
    const none = buildReport(input([endMarker()]));
    expect(reportSummary(none)).toBe("Every recurring charge in your statements is in Subscriptions.");
  });

  it("the sentences are plain facts", () => {
    const r = buildReport(input(statements()));
    const byTitle = (list: { title: string; sentence: string }[], t: string) => list.find((f) => f.title === t)!.sentence;
    expect(byTitle(r.untracked, "Spotify")).toBe("Charged $11.99 every month, 4 times since Sep 1. The next charge would be around Jan 1, 2027.");
    expect(byTitle(r.hikes, "Netflix")).toBe("Went from $15.49 to $17.99 a month on Dec 8. That's $30.00 more a year.");
    expect(byTitle(r.trials, "Meal Kit Shop")).toBe("A $1.00 charge on Nov 1, then $59.99 on Nov 15, 14 days later.");
    expect(byTitle(r.look, "Coffee Cart")).toBe("Charged $4.50 twice on Nov 28.");
    expect(byTitle(r.look, "Overdraft fee")).toBe("Overdraft fee of $35.00 on Nov 30.");
    expect(byTitle(r.bnpl, "Afterpay, Adidas")).toBe("A charge of $31.25 on Nov 20. No plan in Stacked matches it.");
  });

  it("no judgment words, anywhere", () => {
    const banned =
      /\b(bad|risky|risk|safe|unsafe|suspicious|fraud\w*|scam\w*|wast\w*|forg[eo]t\w*|careless|mistake|should|must|warning|alert|danger\w*|overspend\w*|unnecessary|problem\w*|worr\w*|shame\w*|sneaky|hidden|leak\w*|drain\w*|bleed\w*|stop|cancel)\b|!/i;
    const r = buildReport(input(statements()));
    const text = [
      reportSummary(r),
      ...Object.values(SECTION_TITLES),
      ...[...r.untracked, ...r.hikes, ...r.trials, ...r.look, ...r.bnpl].flatMap((f) => [f.title, f.detail, f.sentence]),
    ];
    for (const line of text) expect(line, line).not.toMatch(banned);
  });

  it("a dismissed finding never shows again, even after another import", () => {
    // The same rows imported again hash to the same ids.
    const base = statements();
    const first = buildReport(input(base));
    const ids = [first.untracked[0].id, first.look[0].id, first.hikes[0].id];
    const later = [...base, tx("2026-12-14", 450, "SQ *CORNER BAKERY")];
    const again = buildReport(input(later, { dismissed: ids }));
    const shown = new Set([...again.untracked, ...again.look, ...again.hikes].map((f) => f.id));
    for (const id of ids) expect(shown.has(id)).toBe(false);
    expect(again.dismissedCount).toBe(3);
  });

  it("a recurring charge called normal stays dismissed when its price moves a little", () => {
    const before = buildReport(input(series("SPOTIFY USA", 1199, 4, "2026-12-01", { months: 1 })));
    const dismissed = [before.untracked[0].id];
    const after = buildReport(input(series("SPOTIFY USA", [1199, 1199, 1199, 1199, 1299], 5, "2027-01-01", { months: 1 }), { dismissed }));
    expect(after.untracked).toEqual([]);
    expect(after.hikes).toHaveLength(1);
    expect(untrackedId({ merchantKey: "spotify", cadence: "monthly", latestCents: 1299 })).toBe("untracked:spotify:monthly:1299");
  });

  it("a matched installment, not yet paid, offers Mark paid", () => {
    const plan: Plan = {
      id: "plan-adidas",
      provider: "afterpay",
      merchant: "Adidas",
      purchaseCents: 12500,
      planType: "pay_in_4",
      startDate: "2026-11-20",
      installmentCount: 4,
      firstPaymentAtPurchase: true,
      createdAt: "2026-11-20T00:00:00.000Z",
    };
    const r = buildReport(input(statements(), { plans: [{ plan, payments: paymentsForPlan(plan, []) }] }));
    expect(r.bnpl).toHaveLength(1);
    expect(r.bnpl[0].data).toMatchObject({ kind: "matched", planId: "plan-adidas", index: 0 });
    expect(r.bnpl[0].sentence).toBe("$31.25 on Nov 20 matches payment 1 of 4, due Nov 20. It isn't marked paid yet.");
  });

  it("an empty statement has nothing to say", () => {
    const r = buildReport(input([]));
    expect(findingCount(r)).toBe(0);
    expect(r.from).toBeNull();
  });
});

describe("prefilled Add to Subscriptions", () => {
  it("name, price, cycle, the next charge on or after today, and a category", () => {
    const [r] = findRecurring(series("NETFLIX.COM", 1549, 4, "2026-10-08", { months: 1 }));
    expect(subscriptionPrefill(r, TODAY)).toMatchObject({
      name: "Netflix",
      price: "15.49",
      cycle: "monthly",
      nextRenewal: "2027-01-08",
      category: "streaming",
      status: "active",
      isTrial: false,
      notes: "",
    });
  });

  it("every 2 weeks becomes its monthly cost, with a note", () => {
    const [r] = findRecurring(series("SQ *CLEANING CO", 8000, 4, "2026-12-10", { days: 14 }));
    expect(subscriptionPrefill(r, TODAY)).toMatchObject({
      price: "173.33",
      cycle: "monthly",
      category: "other",
      notes: "Charged $80.00 every 2 weeks on my statement.",
    });
  });

  it("a trial is added at its full price", () => {
    const ts = [tx("2026-11-01", 100, "SQ *MEAL KIT SHOP"), tx("2026-11-15", 5999, "SQ *MEAL KIT SHOP")];
    const [t] = findTrials(ts, []);
    expect(trialPrefill(t, TODAY)).toMatchObject({ name: "Meal Kit Shop", price: "59.99", cycle: "monthly", nextRenewal: "2026-12-15" });
  });
});

/** Runs `f` and measures this process's CPU time, which other processes can't inflate. */
function timed<T>(f: () => T): { value: T; cpuMs: number } {
  const before = process.cpuUsage();
  const value = f();
  const used = process.cpuUsage(before);
  return { value, cpuMs: (used.user + used.system) / 1000 };
}

/** A small seeded random number generator (mulberry32), so the big test is the same every run. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("a 10,000-row history", () => {
  it("is checked in a few seconds at most, and everyday shopping isn't a subscription", () => {
    const rand = random(42);
    const shops = [
      ["SQ *BLUE BOTTLE COFFEE", 450, 900],
      ["TRADER JOE S #552 OAKLAND CA", 2500, 14000],
      ["AMZN Mktp US*AB12", 800, 12000],
      ["SHELL OIL 57444", 3000, 7000],
      ["SQ *CORNER BAKERY", 300, 2500],
      ["WHOLEFDS OAK #10141", 1500, 16000],
      ["CHIPOTLE 1234", 1100, 2400],
      ["TARGET T-1234", 1000, 20000],
    ] as const;
    const ts: StatementTransaction[] = [];
    for (let i = 0; ts.length < 9_960; i++) {
      const [d, lo, hi] = shops[Math.floor(rand() * shops.length)];
      ts.push(tx(addDaysISO("2025-01-01", Math.floor(rand() * 700)), Math.round(lo + rand() * (hi - lo)), d));
    }
    for (let m = 0; m < 23; m++) ts.push(tx(addMonthsISO("2025-01-08", m), 1549, "NETFLIX.COM"));
    for (let m = 0; m < 17; m++) ts.push(tx(addMonthsISO("2025-07-03", m), m < 12 ? 1099 : 1199, "SPOTIFY USA"));
    const r = timed(() => buildReport(input(ts)));
    const ms = r.cpuMs;
    expect(r.value.recurring.map((x) => [x.merchant, x.cadence, x.charges.length]).sort()).toEqual([
      ["Netflix", "monthly", 23],
      ["Spotify", "monthly", 17],
    ]);
    expect(r.value.hikes.map((f) => f.title)).toEqual(["Spotify"]);
    // CPU time, so other test files running alongside don't count. About
    // 0.4 s; the browser timing is measured separately.
    expect(ms).toBeLessThan(2000);
  });
});
