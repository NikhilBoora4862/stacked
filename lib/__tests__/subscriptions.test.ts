import { describe, expect, it } from "vitest";
import {
  buildSubscriptionTiles,
  describePriceChange,
  renewalWhen,
  inDays,
  isBilling,
  latestPriceChange,
  monthlyCostCents,
  nextChargeDate,
  nextRenewal,
  priceChange,
  recentPriceIncreases,
  renewalAfter,
  sortSubscriptions,
  sortedHistory,
  subscriptionAlerts,
  subscriptionState,
  subscriptionTotals,
  trialsEndingSoon,
  upcomingRenewals,
  withCancelled,
  withPriceChange,
  yearlyCostCents,
} from "@/lib/subscriptions";
import type { Subscription } from "@/lib/types";

const TODAY = "2026-12-03";

/**
 * A subscription for a test. `trial: <date>` makes it a free trial ending
 * that day, the way the form saves one (first charge that day, at the
 * price after the trial).
 */
function sub(
  fields: Partial<Subscription> & Pick<Subscription, "id"> & { trial?: string },
): Subscription {
  const { trial, ...rest } = fields;
  const priceCents = rest.priceCents ?? 1000;
  return {
    name: rest.id,
    priceCents,
    cycle: "monthly",
    nextRenewal: trial ?? "2026-12-10",
    status: "active",
    isTrial: !!trial,
    ...(trial ? { trialEndsOn: trial, priceAfterTrial: priceCents } : {}),
    category: "streaming",
    priceHistory: [{ date: "2026-01-01", priceCents }],
    createdAt: "2026-01-01T12:00:00.000Z",
    ...rest,
  };
}

describe("yearlyCostCents and monthlyCostCents", () => {
  it("counts 52 weeks, 12 months, 4 quarters or 1 year", () => {
    expect(yearlyCostCents({ priceCents: 1000, cycle: "weekly" })).toBe(52000);
    expect(yearlyCostCents({ priceCents: 1549, cycle: "monthly" })).toBe(18588);
    expect(yearlyCostCents({ priceCents: 2999, cycle: "quarterly" })).toBe(11996);
    expect(yearlyCostCents({ priceCents: 9900, cycle: "yearly" })).toBe(9900);
  });

  it("is a twelfth of the yearly cost, rounded to the cent", () => {
    expect(monthlyCostCents({ priceCents: 1549, cycle: "monthly" })).toBe(1549);
    expect(monthlyCostCents({ priceCents: 9900, cycle: "yearly" })).toBe(825);
    // $10 a week: 520 / 12 = 43.333…
    expect(monthlyCostCents({ priceCents: 1000, cycle: "weekly" })).toBe(4333);
    // $29.99 a quarter: 119.96 / 12 = 9.9966…
    expect(monthlyCostCents({ priceCents: 2999, cycle: "quarterly" })).toBe(1000);
    // $1.99 a year: 16.58… cents.
    expect(monthlyCostCents({ priceCents: 199, cycle: "yearly" })).toBe(17);
  });
});

describe("subscriptionTotals", () => {
  it("adds up billing subscriptions only, rounding the monthly total once", () => {
    const subs = [
      sub({ id: "a", priceCents: 1549 }),
      sub({ id: "b", priceCents: 9900, cycle: "yearly" }),
      sub({ id: "c", priceCents: 1000, cycle: "weekly" }),
      sub({ id: "paused", priceCents: 5000, status: "paused" }),
      sub({ id: "gone", priceCents: 5000, status: "cancelled" }),
    ];
    const t = subscriptionTotals(subs, TODAY);
    expect(t.yearlyCents).toBe(18588 + 9900 + 52000);
    // 80488 / 12 = 6707.33: one rounding, not three.
    expect(t.monthlyCents).toBe(6707);
    expect(t.billingCount).toBe(3);
    expect(t.trialCount).toBe(0);
    expect(t.trialMonthlyCents).toBe(0);
  });

  it("keeps open trials apart, and counts a trial once it has ended", () => {
    const open = sub({ id: "open", priceCents: 1399, trial: "2026-12-06" });
    const ended = sub({ id: "ended", priceCents: 999, trial: "2026-12-01" });
    const endsToday = sub({ id: "today", priceCents: 500, trial: TODAY });
    const t = subscriptionTotals([open, ended, endsToday], TODAY);
    expect(t.billingCount).toBe(2);
    expect(t.monthlyCents).toBe(999 + 500);
    expect(t.trialCount).toBe(1);
    expect(t.trialMonthlyCents).toBe(1399);
  });

  it("is zero with nothing to add", () => {
    expect(subscriptionTotals([], TODAY)).toEqual({
      monthlyCents: 0,
      yearlyCents: 0,
      billingCount: 0,
      trialCount: 0,
      trialMonthlyCents: 0,
    });
  });
});

describe("isBilling", () => {
  it("is true for active subscriptions and trials past their end", () => {
    expect(isBilling(sub({ id: "a" }), TODAY)).toBe(true);
    expect(isBilling(sub({ id: "t", trial: "2026-12-04" }), TODAY)).toBe(false);
    expect(isBilling(sub({ id: "t", trial: TODAY }), TODAY)).toBe(true);
    expect(isBilling(sub({ id: "p", status: "paused" }), TODAY)).toBe(false);
    expect(isBilling(sub({ id: "c", status: "cancelled" }), TODAY)).toBe(false);
  });
});

describe("renewalAfter", () => {
  it("steps by cycle from the anchor", () => {
    expect(renewalAfter("2026-12-03", "weekly", 2)).toBe("2026-12-17");
    expect(renewalAfter("2026-12-03", "monthly", 1)).toBe("2027-01-03");
    expect(renewalAfter("2026-12-03", "quarterly", 1)).toBe("2027-03-03");
    expect(renewalAfter("2026-12-03", "yearly", 1)).toBe("2027-12-03");
  });

  it("clamps the 31st to short months without drifting", () => {
    const dates = [0, 1, 2, 3].map((n) => renewalAfter("2027-01-31", "monthly", n));
    expect(dates).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });

  it("puts a Feb 29 yearly renewal on Feb 28, and back on the 29th in leap years", () => {
    expect(renewalAfter("2028-02-29", "yearly", 1)).toBe("2029-02-28");
    expect(renewalAfter("2028-02-29", "yearly", 4)).toBe("2032-02-29");
  });
});

describe("nextChargeDate", () => {
  it("is the stored renewal when it hasn't passed", () => {
    expect(nextChargeDate(sub({ id: "a", nextRenewal: "2026-12-10" }), TODAY)).toBe("2026-12-10");
    expect(nextChargeDate(sub({ id: "a", nextRenewal: TODAY }), TODAY)).toBe(TODAY);
  });

  it("rolls a passed renewal forward a cycle at a time", () => {
    expect(nextChargeDate(sub({ id: "m", nextRenewal: "2026-10-31" }), TODAY)).toBe("2026-12-31");
    expect(nextChargeDate(sub({ id: "w", cycle: "weekly", nextRenewal: "2026-11-01" }), TODAY)).toBe("2026-12-06");
    expect(nextChargeDate(sub({ id: "q", cycle: "quarterly", nextRenewal: "2026-03-15" }), TODAY)).toBe("2026-12-15");
    expect(nextChargeDate(sub({ id: "y", cycle: "yearly", nextRenewal: "2020-12-02" }), TODAY)).toBe("2027-12-02");
    // Years behind, monthly: still exact.
    expect(nextChargeDate(sub({ id: "old", nextRenewal: "2021-01-31" }), TODAY)).toBe("2026-12-31");
  });

  it("starts a trial's charges on the day it ends", () => {
    const trial = sub({ id: "t", trial: "2026-12-06", nextRenewal: "2026-12-20" });
    expect(nextChargeDate(trial, TODAY)).toBe("2026-12-06");
  });

  it("is null for paused and cancelled subscriptions", () => {
    expect(nextChargeDate(sub({ id: "p", status: "paused" }), TODAY)).toBeNull();
    expect(nextChargeDate(sub({ id: "c", status: "cancelled" }), TODAY)).toBeNull();
  });
});

describe("upcomingRenewals", () => {
  const subs = [
    sub({ id: "Netflix", priceCents: 1549, nextRenewal: "2026-12-04" }),
    sub({ id: "Gym", priceCents: 1000, cycle: "weekly", nextRenewal: "2026-12-05" }),
    sub({ id: "Cloud", priceCents: 9900, cycle: "yearly", nextRenewal: "2027-06-01" }),
    sub({ id: "Disney+", priceCents: 1399, trial: "2026-12-06" }),
    sub({ id: "Paused", status: "paused", nextRenewal: "2026-12-04" }),
    sub({ id: "Gone", status: "cancelled", nextRenewal: "2026-12-04" }),
  ];

  it("lists every charge in the window, soonest first", () => {
    const r = upcomingRenewals(subs, TODAY, 14).map((x) => [x.subscription.name, x.date, x.amountCents]);
    expect(r).toEqual([
      ["Netflix", "2026-12-04", 1549],
      ["Gym", "2026-12-05", 1000],
      ["Disney+", "2026-12-06", 1399],
      ["Gym", "2026-12-12", 1000],
    ]);
  });

  it("marks the first charge after a trial", () => {
    const r = upcomingRenewals(subs, TODAY, 40).filter((x) => x.subscription.name === "Disney+");
    expect(r.map((x) => [x.date, x.afterTrial])).toEqual([
      ["2026-12-06", true],
      ["2027-01-06", false],
    ]);
  });

  it("includes today and sorts same-day charges by name", () => {
    const two = [
      sub({ id: "Zeta", nextRenewal: TODAY }),
      sub({ id: "Alpha", nextRenewal: TODAY }),
    ];
    expect(upcomingRenewals(two, TODAY, 0).map((x) => x.subscription.name)).toEqual(["Alpha", "Zeta"]);
  });

  it("is empty with nothing billing", () => {
    expect(upcomingRenewals([], TODAY)).toEqual([]);
    expect(upcomingRenewals([sub({ id: "p", status: "paused" })], TODAY)).toEqual([]);
  });

  it("gives the soonest one as nextRenewal", () => {
    expect(nextRenewal(subs, TODAY)?.subscription.name).toBe("Netflix");
    expect(nextRenewal([], TODAY)).toBeNull();
  });
});

describe("trialsEndingSoon", () => {
  const subs = [
    sub({ id: "Later", trial: "2026-12-20" }),
    sub({ id: "Soon", trial: "2026-12-06" }),
    sub({ id: "Today", trial: TODAY }),
    sub({ id: "Over", trial: "2026-12-01" }),
    sub({ id: "Active", trialEndsOn: "2026-12-05" }),
  ];

  it("lists open trials ending within the window, with days left", () => {
    expect(trialsEndingSoon(subs, TODAY).map((t) => [t.subscription.name, t.daysLeft])).toEqual([
      ["Today", 0],
      ["Soon", 3],
    ]);
    expect(trialsEndingSoon(subs, TODAY, 30)).toHaveLength(3);
  });

  it("says when in words", () => {
    expect([0, 1, 3].map(inDays)).toEqual(["today", "tomorrow", "in 3 days"]);
  });
});

describe("price changes", () => {
  const spotify = sub({
    id: "Spotify",
    priceCents: 1199,
    priceHistory: [
      { date: "2025-06-01", priceCents: 999 },
      { date: "2026-11-20", priceCents: 1199 },
      { date: "2026-01-01", priceCents: 1099 },
    ],
  });

  it("sorts the history and keeps one price per day", () => {
    expect(
      sortedHistory([
        { date: "2026-02-01", priceCents: 2 },
        { date: "2026-01-01", priceCents: 1 },
        { date: "2026-02-01", priceCents: 3 },
      ]),
    ).toEqual([
      { date: "2026-01-01", priceCents: 1 },
      { date: "2026-02-01", priceCents: 3 },
    ]);
  });

  it("finds the latest change: old price, new price, percent and cost a year", () => {
    expect(latestPriceChange(spotify)).toEqual({
      fromCents: 1099,
      toCents: 1199,
      date: "2026-11-20",
      percent: 9.1,
      perYearCents: 1200,
    });
  });

  it("works for drops and other cycles", () => {
    expect(priceChange(2000, 1500, "monthly", TODAY)).toMatchObject({ percent: -25, perYearCents: -6000 });
    expect(priceChange(9900, 11900, "yearly", TODAY)).toMatchObject({ percent: 20.2, perYearCents: 2000 });
    expect(priceChange(1000, 1100, "weekly", TODAY).perYearCents).toBe(5200);
    expect(priceChange(0, 500, "monthly", TODAY).percent).toBe(0);
  });

  it("is null with one price, or when the price didn't change", () => {
    expect(latestPriceChange(sub({ id: "one" }))).toBeNull();
    expect(
      latestPriceChange(
        sub({
          id: "same",
          priceHistory: [
            { date: "2026-01-01", priceCents: 1000 },
            { date: "2026-06-01", priceCents: 1000 },
          ],
        }),
      ),
    ).toBeNull();
  });

  it("describes a change in words", () => {
    expect(describePriceChange(priceChange(1099, 1199, "monthly", TODAY))).toBe(
      "Up 9.1%, $12.00 more a year",
    );
    expect(describePriceChange(priceChange(2000, 1500, "monthly", TODAY))).toBe(
      "Down 25%, $60.00 less a year",
    );
  });

  it("lists recent increases only, newest first", () => {
    const older = sub({
      id: "Older",
      priceHistory: [
        { date: "2025-01-01", priceCents: 500 },
        { date: "2026-10-01", priceCents: 600 },
      ],
    });
    const future = sub({
      id: "Future",
      priceHistory: [
        { date: "2025-01-01", priceCents: 500 },
        { date: "2027-01-01", priceCents: 600 },
      ],
    });
    const drop = sub({
      id: "Drop",
      priceHistory: [
        { date: "2025-01-01", priceCents: 600 },
        { date: "2026-12-01", priceCents: 500 },
      ],
    });
    const cancelled = withCancelled({ ...spotify, id: "Cancelled", name: "Cancelled" });
    const r = recentPriceIncreases([older, future, drop, spotify, cancelled], TODAY);
    expect(r.map((x) => x.subscription.name)).toEqual(["Spotify"]);
  });

  it("logs a new price in the history and makes it current", () => {
    const next = withPriceChange(spotify, 1299, TODAY);
    expect(next.priceCents).toBe(1299);
    expect(next.priceHistory.at(-1)).toEqual({ date: TODAY, priceCents: 1299 });
    expect(next.priceHistory).toHaveLength(4);
    expect(latestPriceChange(next)).toMatchObject({ fromCents: 1199, toCents: 1299 });
    // The original is untouched.
    expect(spotify.priceCents).toBe(1199);
  });

  it("replaces a price already logged that day, and keeps a backdated one out of the current price", () => {
    const sameDay = withPriceChange(withPriceChange(spotify, 1299, TODAY), 1249, TODAY);
    expect(sameDay.priceHistory.filter((p) => p.date === TODAY)).toEqual([{ date: TODAY, priceCents: 1249 }]);
    const backdated = withPriceChange(spotify, 1049, "2025-09-01");
    expect(backdated.priceCents).toBe(1199);
  });
});

describe("sortSubscriptions", () => {
  it("puts billing ones first by next charge, then paused, then cancelled", () => {
    const subs = [
      sub({ id: "Cancelled", status: "cancelled" }),
      sub({ id: "Later", nextRenewal: "2026-12-20" }),
      sub({ id: "Paused", status: "paused" }),
      sub({ id: "Trial", trial: "2026-12-12" }),
      sub({ id: "Soon", nextRenewal: "2026-12-04" }),
    ];
    expect(sortSubscriptions(subs, TODAY).map((s) => s.name)).toEqual([
      "Soon",
      "Trial",
      "Later",
      "Paused",
      "Cancelled",
    ]);
  });

  it("puts trials ending within 3 days at the top, soonest first, under ended ones", () => {
    const subs = [
      sub({ id: "Renews tomorrow", nextRenewal: "2026-12-04" }),
      sub({ id: "In 3 days", trial: "2026-12-06" }),
      sub({ id: "In 4 days", trial: "2026-12-07" }),
      sub({ id: "Today", trial: TODAY }),
      sub({ id: "Ended", trial: "2026-12-01" }),
      sub({ id: "Paused trial", trial: "2026-12-04", status: "paused" }),
    ];
    expect(sortSubscriptions(subs, TODAY).map((s) => s.name)).toEqual([
      "Ended",
      "Today",
      "In 3 days",
      "Renews tomorrow",
      "In 4 days",
      "Paused trial",
    ]);
  });
});

describe("subscriptionAlerts", () => {
  const subs = [
    sub({ id: "Disney+", priceCents: 1399, trial: "2026-12-06" }),
    sub({ id: "Paramount+", priceCents: 799, trial: "2026-12-04" }),
    sub({ id: "Later trial", trial: "2026-12-10" }),
    sub({ id: "Netflix", priceCents: 1549, nextRenewal: "2026-12-04" }),
    sub({ id: "Gym", priceCents: 1000, cycle: "weekly", nextRenewal: "2026-11-27" }),
    sub({ id: "Paused", status: "paused", nextRenewal: "2026-12-04" }),
    sub({
      id: "Spotify",
      priceCents: 1199,
      priceHistory: [
        { date: "2026-01-01", priceCents: 1099 },
        { date: "2026-11-20", priceCents: 1199 },
      ],
    }),
  ];

  it("lists trials ending within 3 days, renewals tomorrow and recent price rises", () => {
    expect(subscriptionAlerts(subs, TODAY)).toEqual([
      {
        kind: "trial-ending",
        subscriptionId: "Paramount+",
        title: "Paramount+ trial ends tomorrow",
        detail: "Then $7.99 a month",
      },
      {
        kind: "trial-ending",
        subscriptionId: "Disney+",
        title: "Disney+ trial ends in 3 days",
        detail: "Then $13.99 a month",
      },
      {
        kind: "renews-tomorrow",
        subscriptionId: "Gym",
        title: "Gym renews tomorrow",
        detail: "$10.00 a week",
      },
      {
        kind: "renews-tomorrow",
        subscriptionId: "Netflix",
        title: "Netflix renews tomorrow",
        detail: "$15.49 a month",
      },
      {
        kind: "price-up",
        subscriptionId: "Spotify",
        title: "Spotify went up to $11.99 a month",
        detail: "From $10.99 on Nov 20, $12.00 more a year",
      },
    ]);
  });

  it("is empty when nothing needs attention", () => {
    expect(subscriptionAlerts([sub({ id: "Quiet", nextRenewal: "2026-12-20" })], TODAY)).toEqual([]);
  });
});

describe("subscriptionState", () => {
  it("says when it renews, and the price the other way round", () => {
    expect(subscriptionState(sub({ id: "a", priceCents: 1549, nextRenewal: "2026-12-04" }), TODAY)).toEqual({
      tag: null,
      tone: null,
      text: "Renews tomorrow",
      aside: "$185.88 a year",
    });
    expect(subscriptionState(sub({ id: "a", nextRenewal: TODAY }), TODAY).text).toBe("Renews today");
    expect(
      subscriptionState(sub({ id: "y", priceCents: 13900, cycle: "yearly", nextRenewal: "2027-02-16" }), TODAY),
    ).toEqual({ tag: null, tone: null, text: "Renews Feb 16, 2027", aside: "$11.58 a month" });
  });

  it("tags trials with the amber badge, and paused and cancelled ones quietly", () => {
    expect(
      subscriptionState(sub({ id: "t", priceCents: 1399, trial: "2026-12-06" }), TODAY),
    ).toEqual({ tag: "Trial ends in 3 days", tone: "amber", text: null, aside: "Then $13.99 a month" });
    expect(subscriptionState(sub({ id: "t", trial: TODAY }), TODAY).tag).toBe("Trial ends today");
    // Ended and not answered yet: still a trial, waiting for "Did you cancel?".
    expect(subscriptionState(sub({ id: "t", trial: "2026-11-20" }), TODAY)).toEqual({
      tag: "Trial ended",
      tone: "amber",
      text: "On Nov 20",
      aside: "$10.00 a month",
    });
    expect(subscriptionState(sub({ id: "p", status: "paused" }), TODAY)).toEqual({
      tag: "Paused",
      tone: "quiet",
      text: "Not charging",
      aside: null,
    });
    expect(subscriptionState(sub({ id: "c", status: "cancelled" }), TODAY).tag).toBe("Cancelled");
  });
});

describe("buildSubscriptionTiles", () => {
  it("sums the month, names the next renewal, and adds up trials and price rises", () => {
    const subs = [
      sub({ id: "Netflix", priceCents: 1549, nextRenewal: "2026-12-04" }),
      sub({ id: "Disney+", priceCents: 1399, trial: "2026-12-06" }),
      sub({ id: "Max", priceCents: 999, trial: "2026-12-20" }),
      sub({
        id: "Spotify",
        priceCents: 1199,
        nextRenewal: "2026-12-15",
        priceHistory: [
          { date: "2026-01-01", priceCents: 1099 },
          { date: "2026-11-20", priceCents: 1199 },
        ],
      }),
    ];
    expect(buildSubscriptionTiles(subs, TODAY)).toEqual([
      {
        key: "monthly",
        label: "Monthly total",
        cents: 2748,
        context: "2 charging now, $329.76 a year",
      },
      { key: "next", label: "Next renewal", cents: 1549, context: "Netflix, tomorrow" },
      {
        key: "trials",
        label: "Trials ending",
        cents: 2398,
        context: "A month once Disney+ ends in 3 days (and 1 more)",
      },
      { key: "prices", label: "Price rises", cents: 1200, context: "A year more, Spotify" },
    ]);
  });

  it("reads plainly with nothing in each", () => {
    const tiles = buildSubscriptionTiles([sub({ id: "Paused", status: "paused" })], TODAY);
    expect(tiles.map((t) => [t.cents, t.context])).toEqual([
      [0, "0 charging now, $0.00 a year"],
      [0, "Nothing renewing"],
      [0, "No trials in the next 30 days"],
      [0, "None in the last 30 days"],
    ]);
  });
});

describe("renewalWhen", () => {
  it("says today and tomorrow, then the date", () => {
    expect(renewalWhen(TODAY, TODAY)).toBe("today");
    expect(renewalWhen("2026-12-04", TODAY)).toBe("tomorrow");
    expect(renewalWhen("2026-12-05", TODAY)).toBe("Dec 5");
    expect(renewalWhen("2027-01-05", TODAY)).toBe("Jan 5, 2027");
  });
});
