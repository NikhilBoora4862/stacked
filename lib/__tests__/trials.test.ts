import { describe, expect, it } from "vitest";
import { buildDemoData } from "@/lib/demo";
import {
  endedTrials,
  isBilling,
  isEndedTrial,
  isOpenTrial,
  nextChargeDate,
  normalizeSubscription,
  sortSubscriptions,
  subscriptionAlerts,
  subscriptionTotals,
  trialBadge,
  trialQuestion,
  trialsEndingSoon,
  upcomingRenewals,
  withCancelled,
  withPriceChange,
  withTrialCancelled,
  withTrialKept,
} from "@/lib/subscriptions";
import type { StoredSubscription, Subscription } from "@/lib/types";

/*
 * Free trials: isTrial, trialEndsOn and priceAfterTrial. Reading older data
 * (no fields, or the old status "trial"), the badge, the list order, the
 * bell, and the one question once a trial ends: Kept it or Cancelled.
 */

const TODAY = "2026-12-05";

function trial(fields: Partial<Subscription> & { id: string; ends: string }): Subscription {
  const { ends, ...rest } = fields;
  const priceCents = rest.priceCents ?? 1399;
  return {
    name: rest.id,
    priceCents,
    cycle: "monthly",
    nextRenewal: ends,
    status: "active",
    isTrial: true,
    trialEndsOn: ends,
    priceAfterTrial: priceCents,
    category: "streaming",
    priceHistory: [{ date: "2026-12-01", priceCents }],
    createdAt: "2026-12-01T12:00:00.000Z",
    ...rest,
  };
}

const regular: Subscription = {
  id: "netflix",
  name: "Netflix",
  priceCents: 1549,
  cycle: "monthly",
  nextRenewal: "2026-12-20",
  status: "active",
  isTrial: false,
  category: "streaming",
  priceHistory: [{ date: "2026-01-20", priceCents: 1549 }],
  createdAt: "2026-01-20T12:00:00.000Z",
};

describe("normalizeSubscription: reading what any version saved", () => {
  const before: StoredSubscription = {
    id: "spotify",
    name: "Spotify",
    priceCents: 1199,
    cycle: "monthly",
    nextRenewal: "2026-12-12",
    status: "active",
    category: "music",
    priceHistory: [{ date: "2026-01-12", priceCents: 1199 }],
    createdAt: "2026-01-12T12:00:00.000Z",
  };

  it("reads a subscription saved before trials had fields as not a trial", () => {
    expect(normalizeSubscription(before)).toEqual({ ...before, isTrial: false });
  });

  it("reads the old status \"trial\" as an active trial ending on its trialEnd, at its price", () => {
    const old: StoredSubscription = {
      ...before,
      id: "disney",
      priceCents: 1399,
      priceHistory: [{ date: "2026-12-01", priceCents: 1399 }],
      status: "trial",
      trialEnd: "2026-12-08",
      nextRenewal: "2026-12-08",
    };
    const read = normalizeSubscription(old);
    expect(read).toMatchObject({
      status: "active",
      isTrial: true,
      trialEndsOn: "2026-12-08",
      priceAfterTrial: 1399,
      priceCents: 1399,
    });
    expect(read).not.toHaveProperty("trialEnd");
    // It's the same trial to the rest of the app.
    expect(trialBadge(read, TODAY)).toBe("Trial ends in 3 days");
    expect(nextChargeDate(read, TODAY)).toBe("2026-12-08");
  });

  it("fills a trial's missing end and price after from its renewal date and price", () => {
    expect(normalizeSubscription({ ...before, isTrial: true })).toMatchObject({
      isTrial: true,
      trialEndsOn: "2026-12-12",
      priceAfterTrial: 1199,
    });
  });

  it("drops trial fields from a subscription that isn't a trial", () => {
    const read = normalizeSubscription({
      ...before,
      isTrial: false,
      trialEndsOn: "2026-12-08",
      priceAfterTrial: 1199,
    });
    expect(read).toEqual({ ...before, isTrial: false });
  });

  it("changes nothing the second time, and never touches what it was given", () => {
    const stored: StoredSubscription = { ...before, status: "trial", trialEnd: "2026-12-08" };
    const copy = structuredClone(stored);
    const once = normalizeSubscription(stored);
    expect(normalizeSubscription(once)).toEqual(once);
    expect(stored).toEqual(copy);
    expect(normalizeSubscription(regular)).toEqual(regular);
    expect(normalizeSubscription(trial({ id: "t", ends: "2026-12-07" }))).toEqual(
      trial({ id: "t", ends: "2026-12-07" }),
    );
  });
});

describe("the trial badge", () => {
  it("counts the days to the end, in amber words: \"in N days\" from 2, \"tomorrow\" at 1", () => {
    expect(trialBadge(trial({ id: "t", ends: "2026-12-08" }), TODAY)).toBe("Trial ends in 3 days");
    expect(trialBadge(trial({ id: "t", ends: "2026-12-07" }), TODAY)).toBe("Trial ends in 2 days");
    expect(trialBadge(trial({ id: "t", ends: "2026-12-06" }), TODAY)).toBe("Trial ends tomorrow");
    expect(trialBadge(trial({ id: "t", ends: "2027-01-04" }), TODAY)).toBe("Trial ends in 30 days");
  });

  it("says \"Trial ends today\" on its last day and \"Trial ended\" after", () => {
    expect(trialBadge(trial({ id: "t", ends: TODAY }), TODAY)).toBe("Trial ends today");
    expect(trialBadge(trial({ id: "t", ends: "2026-12-04" }), TODAY)).toBe("Trial ended");
  });

  it("is only on active trials", () => {
    expect(trialBadge(regular, TODAY)).toBeNull();
    expect(trialBadge(trial({ id: "t", ends: "2026-12-07", status: "paused" }), TODAY)).toBeNull();
    expect(trialBadge(withCancelled(trial({ id: "t", ends: "2026-12-07" })), TODAY)).toBeNull();
  });

  it("counts across a month and a year end, and a leap day", () => {
    expect(trialBadge(trial({ id: "t", ends: "2027-01-01" }), "2026-12-31")).toBe("Trial ends tomorrow");
    expect(trialBadge(trial({ id: "t", ends: "2028-03-01" }), "2028-02-28")).toBe("Trial ends in 2 days");
  });
});

describe("what a trial costs, and when", () => {
  const t = trial({ id: "disney", ends: "2026-12-07" });

  it("charges nothing until its end date, then the price after the trial", () => {
    expect(isOpenTrial(t, TODAY)).toBe(true);
    expect(isBilling(t, TODAY)).toBe(false);
    expect(isBilling(t, "2026-12-07")).toBe(true);
    expect(nextChargeDate(t, TODAY)).toBe("2026-12-07");
    const totals = subscriptionTotals([t, regular], TODAY);
    expect(totals).toMatchObject({ billingCount: 1, trialCount: 1, trialMonthlyCents: 1399 });
  });

  it("puts the first charge in renewals, marked as after the trial", () => {
    const [first, second] = upcomingRenewals([t], TODAY, 40);
    expect(first).toMatchObject({ date: "2026-12-07", amountCents: 1399, afterTrial: true });
    expect(second).toMatchObject({ date: "2027-01-07", afterTrial: false });
  });

  it("counts an ended, unanswered trial as charging", () => {
    const ended = trial({ id: "max", ends: "2026-12-01" });
    expect(isEndedTrial(ended, TODAY)).toBe(true);
    expect(isOpenTrial(ended, TODAY)).toBe(false);
    expect(isBilling(ended, TODAY)).toBe(true);
    expect(nextChargeDate(ended, TODAY)).toBe("2027-01-01");
  });

  it("a paused trial charges nothing and isn't asked about", () => {
    const paused = trial({ id: "p", ends: "2026-12-01", status: "paused" });
    expect(isBilling(paused, TODAY)).toBe(false);
    expect(isEndedTrial(paused, TODAY)).toBe(false);
    expect(trialsEndingSoon([trial({ id: "q", ends: "2026-12-06", status: "paused" })], TODAY)).toEqual([]);
  });
});

describe("trials ending soon, at the top, and in the bell", () => {
  const subs = [
    regular,
    trial({ id: "Disney+", ends: "2026-12-07" }),
    trial({ id: "Paramount+", ends: TODAY, priceCents: 799 }),
    trial({ id: "Hulu", ends: "2026-12-09" }),
    trial({ id: "Max", ends: "2026-12-02", priceCents: 999 }),
  ];

  it("sorts ended trials, then trials ending within 3 days, above everything else", () => {
    expect(sortSubscriptions(subs, TODAY).map((s) => s.name)).toEqual([
      "Max",
      "Paramount+",
      "Disney+",
      "Hulu",
      "Netflix",
    ]);
  });

  it("puts \"Did you cancel …?\" first in the bell, then trials ending within 3 days", () => {
    const alerts = subscriptionAlerts(subs, TODAY);
    expect(alerts.map((a) => [a.kind, a.title])).toEqual([
      ["trial-ended", "Did you cancel Max?"],
      ["trial-ending", "Paramount+ trial ends today"],
      ["trial-ending", "Disney+ trial ends in 2 days"],
    ]);
    expect(alerts[0].detail).toBe("The free trial ended Dec 2");
    expect(alerts[1].detail).toBe("Then $7.99 a month");
  });

  it("lists ended trials oldest first, and asks about each one", () => {
    const more = [...subs, trial({ id: "Apple TV+", ends: "2026-11-30" })];
    expect(endedTrials(more, TODAY).map((t) => t.subscription.name)).toEqual(["Apple TV+", "Max"]);
    expect(trialQuestion(subs[4])).toBe("Did you cancel Max?");
  });
});

describe("Did you cancel …? Kept it or Cancelled", () => {
  const ended = trial({ id: "max", name: "Max", ends: "2026-12-02", priceCents: 999 });

  it("Kept it: a regular subscription at the price after the trial, from the end date", () => {
    const kept = withTrialKept(ended);
    expect(kept).toMatchObject({
      status: "active",
      isTrial: false,
      priceCents: 999,
      nextRenewal: "2026-12-02",
    });
    expect(kept).not.toHaveProperty("trialEndsOn");
    expect(kept).not.toHaveProperty("priceAfterTrial");
    expect(kept.priceHistory).toEqual(ended.priceHistory);
    expect(isEndedTrial(kept, TODAY)).toBe(false);
    expect(trialBadge(kept, TODAY)).toBeNull();
    // Renewals carry on from the day the trial ended.
    expect(nextChargeDate(kept, TODAY)).toBe("2027-01-02");
    expect(subscriptionAlerts([kept], TODAY)).toEqual([]);
  });

  it("Kept it logs the price after the trial when it differs from the price now", () => {
    const odd = { ...ended, priceAfterTrial: 1299 };
    const kept = withTrialKept(odd);
    expect(kept.priceCents).toBe(1299);
    expect(kept.priceHistory.at(-1)).toEqual({ date: "2026-12-02", priceCents: 1299 });
  });

  it("Cancelled: not a trial any more, marked cancelled, costing nothing", () => {
    const cancelled = withTrialCancelled(ended);
    expect(cancelled).toMatchObject({ status: "cancelled", isTrial: false });
    expect(cancelled).not.toHaveProperty("trialEndsOn");
    expect(isBilling(cancelled, TODAY)).toBe(false);
    expect(nextChargeDate(cancelled, TODAY)).toBeNull();
    expect(subscriptionAlerts([cancelled], TODAY)).toEqual([]);
    expect(sortSubscriptions([cancelled, regular], TODAY).map((s) => s.id)).toEqual(["netflix", "max"]);
  });

  it("leaves a subscription that isn't a trial alone", () => {
    expect(withTrialKept(regular)).toBe(regular);
  });
});

describe("a price change on a trial", () => {
  it("moves the price after the trial with it", () => {
    const t = trial({ id: "t", ends: "2026-12-20" });
    const changed = withPriceChange(t, 1599, TODAY);
    expect(changed).toMatchObject({ priceCents: 1599, priceAfterTrial: 1599 });
    expect(withPriceChange(regular, 1699, TODAY)).not.toHaveProperty("priceAfterTrial");
  });
});

describe("the sample data", () => {
  it("has one free trial, ending in 2 days, that sorts to the top and rings the bell", () => {
    const subscriptions = buildDemoData(TODAY).subscriptions!;
    const trials = subscriptions.filter((s) => s.isTrial);
    expect(trials).toHaveLength(1);
    expect(trials[0]).toMatchObject({
      name: "Disney+",
      status: "active",
      trialEndsOn: "2026-12-07",
      priceAfterTrial: trials[0].priceCents,
    });
    expect(trialBadge(trials[0], TODAY)).toBe("Trial ends in 2 days");
    expect(sortSubscriptions(subscriptions, TODAY)[0].name).toBe("Disney+");
    expect(subscriptionAlerts(subscriptions, TODAY)[0]).toMatchObject({
      kind: "trial-ending",
      title: "Disney+ trial ends in 2 days",
    });
    expect(upcomingRenewals(subscriptions, TODAY, 30).find((r) => r.afterTrial)).toMatchObject({
      date: "2026-12-07",
    });
    // Every sample subscription reads back the same.
    for (const s of subscriptions) expect(normalizeSubscription(s)).toEqual(s);
  });
});
