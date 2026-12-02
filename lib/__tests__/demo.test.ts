import { describe, expect, it } from "vitest";
import { parseBackup, serializeBackup, buildBackupFile } from "@/lib/backup";
import { buildDashboard } from "@/lib/dashboard";
import { addDaysISO, compareISO } from "@/lib/dates";
import { buildDemoData, demoItems } from "@/lib/demo";
import { paymentsForPlan } from "@/lib/plan-payments";
import { upcomingPayDates } from "@/lib/schedule";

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
