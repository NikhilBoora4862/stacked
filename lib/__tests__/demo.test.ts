import { describe, expect, it } from "vitest";
import { parseBackup, serializeBackup, buildBackupFile } from "@/lib/backup";
import { buildDashboard } from "@/lib/dashboard";
import { addDaysISO, compareISO } from "@/lib/dates";
import { buildDemoData, demoItems } from "@/lib/demo";
import { paymentsForPlan } from "@/lib/plan-payments";
import { stackedWeeks, upcomingPayDates } from "@/lib/schedule";
import {
  recentPriceIncreases,
  subscriptionAlerts,
  subscriptionTotals,
  trialsEndingSoon,
} from "@/lib/subscriptions";

function everyDay(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDaysISO(d, 1)) days.push(d);
  return days;
}

const DAYS = [...everyDay("2026-01-01", "2026-12-31"), "2028-02-29"];

describe("buildDemoData", () => {
  it.each(DAYS)("holds its promises on %s", (today) => {
    const data = buildDemoData(today);

    expect(data.plans.length).toBeGreaterThanOrEqual(4);
    expect(data.plans.length).toBeLessThanOrEqual(5);
    expect(
      new Set(data.plans.map((p) => p.provider)).size,
    ).toBeGreaterThanOrEqual(4);

    const items = data.plans.map((plan) => {
      const own = data.paymentStatuses.filter((s) => s.planId === plan.id);
      return { plan, payments: paymentsForPlan(plan, own) };
    });
    const dashboard = buildDashboard(items, today, data.paySchedule);

    expect(dashboard.overdue.length).toBeGreaterThan(0);
    expect(dashboard.stackedWeeks.length).toBeGreaterThan(0);

    const [payday] = upcomingPayDates(data.paySchedule!, today, 1);
    expect(compareISO(payday, today)).toBeGreaterThanOrEqual(0);
    expect(compareISO(payday, addDaysISO(today, 13))).toBeLessThanOrEqual(0);

    // Busy weeks mean something: 2 or 3 of the five weeks from this one,
    // never every week.
    const busy = stackedWeeks(items.flatMap((i) => i.payments)).filter(
      (w) =>
        compareISO(w.weekStart, addDaysISO(today, -6)) >= 0 &&
        compareISO(w.weekStart, addDaysISO(today, 28)) <= 0,
    );
    expect(busy.length).toBeGreaterThanOrEqual(2);
    expect(busy.length).toBeLessThanOrEqual(3);

    // Paid statuses only on payments that are actually in the past.
    for (const s of data.paymentStatuses) {
      expect(compareISO(s.paidAt!, today)).toBeLessThan(0);
    }
  });

  it("passes backup validation (valid plans and statuses)", () => {
    const data = buildDemoData("2026-11-30");
    const parsed = parseBackup(
      serializeBackup(buildBackupFile(data, "2026-11-30T12:00:00.000Z")),
    );
    expect(parsed).toMatchObject({ ok: true, data });
  });

  it("only uses demo- ids", () => {
    const data = buildDemoData("2026-11-30");
    expect(data.plans.every((p) => p.id.startsWith("demo-"))).toBe(true);
  });
});

describe("the sample data in December 2026", () => {
  it.each(["2026-12-01", "2026-12-03"])(
    "viewed on %s, only the weeks of Dec 6 and Dec 20 are busy",
    (today) => {
      const { items } = demoItems(today);
      const weeks = stackedWeeks(items.flatMap((i) => i.payments))
        .filter((w) => w.weekStart >= "2026-11-29" && w.weekStart <= "2026-12-27")
        .map((w) => [w.weekStart, w.payments.length]);
      expect(weeks).toEqual([
        ["2026-12-06", 3],
        ["2026-12-20", 3],
      ]);
    },
  );

  it("keeps the overdue Nike payment and Zara's Jan 2, 2027 payment", () => {
    const { items } = demoItems("2026-12-03");
    const nike = items.find((i) => i.plan.merchant === "Nike")!;
    const zara = items.find((i) => i.plan.merchant === "Zara")!;
    expect(nike.payments[1]).toMatchObject({ dueDate: "2026-11-27", status: "upcoming" });
    expect(zara.payments.at(-1)?.dueDate).toBe("2027-01-02");
  });
});

describe("demoItems", () => {
  it("returns every sample plan with its payments and the pay schedule", () => {
    const { items, paySchedule } = demoItems("2026-12-01");
    expect(items.map((i) => i.plan.merchant)).toEqual([
      "Nike",
      "Zara",
      "Best Buy",
      "Target",
      "Apple",
    ]);
    // The first Nike payment is marked paid; the second is overdue.
    expect(items[0].payments.map((p) => p.status)).toEqual([
      "paid",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
    expect(paySchedule).toEqual({
      frequency: "biweekly",
      nextPayDate: "2026-12-04",
      netPayCents: 115000,
    });
  });
});

describe("the sample subscriptions", () => {
  it.each(DAYS)("give the bell all three kinds of alert on %s", (today) => {
    const subs = buildDemoData(today).subscriptions!;
    expect(subs).toHaveLength(6);
    expect(subs.every((s) => s.id.startsWith("demo-sub-"))).toBe(true);
    const kinds = subscriptionAlerts(subs, today).map((a) => a.kind);
    expect(kinds).toEqual(["trial-ending", "renews-tomorrow", "price-up"]);
    expect(trialsEndingSoon(subs, today, 3)).toHaveLength(1);
    expect(recentPriceIncreases(subs, today)).toHaveLength(1);
  });

  it("cost $42.05 a month, with a $13.99 trial to come", () => {
    const totals = subscriptionTotals(buildDemoData("2026-12-03").subscriptions!, "2026-12-03");
    expect(totals).toMatchObject({
      monthlyCents: 4205,
      yearlyCents: 50464,
      billingCount: 4,
      trialCount: 1,
      trialMonthlyCents: 1399,
    });
  });
});
