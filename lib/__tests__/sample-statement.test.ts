import { describe, expect, it } from "vitest";
import { demoItems } from "@/lib/demo";
import { samplePlanPayment, sampleStatementCsv } from "@/lib/sample-statement";
import { readStatement } from "@/lib/statement";
import { buildReport, type WatchdogPlan } from "@/lib/watchdog";

function report(today: string, plans: WatchdogPlan[]) {
  const r = readStatement(sampleStatementCsv(today, plans));
  if (r.status !== "ok") throw new Error(JSON.stringify(r));
  return { read: r, report: buildReport({ transactions: r.transactions, subscriptions: [], plans, dismissed: [], today }) };
}

describe("the sample statement", () => {
  // Across a year of days, and both ends of a month.
  const days = ["2026-12-15", "2027-01-31", "2027-03-01", "2027-02-28", "2026-07-04", "2028-02-29"];

  it.each(days)("on %s, reads as a Chase card statement with something in every section", (today) => {
    const { items } = demoItems(today);
    const { read, report: r } = report(today, items);
    expect(read.preset).toBe("chase-card");
    expect(read.summary).toMatchObject({ payments: 1, refunds: 1, skipped: 0 });
    expect(r.untracked.map((f) => f.title).sort()).toEqual(["Headspace", "Netflix", "Spotify"]);
    expect(r.hikes.map((f) => [f.title, f.data.oldCents, f.data.newCents])).toEqual([["Netflix", 1549, 1799]]);
    expect(r.trials.map((f) => f.title)).toEqual(["Headspace"]);
    expect(r.look.map((f) => f.data.kind).sort()).toEqual(["duplicate", "fee", "small-unknown", "unusual"]);
    const kinds = r.bnpl.map((f) => f.data.kind).sort();
    expect(kinds).toEqual(samplePlanPayment(items, today) ? ["matched", "unmatched"] : ["unmatched"]);
    for (const f of [...r.untracked, ...r.hikes, ...r.trials, ...r.look, ...r.bnpl]) {
      expect(f.date <= today).toBe(true);
    }
  });

  it("matches one of the sample data's payments, and without plans has none to match", () => {
    const today = "2026-12-15";
    const { items } = demoItems(today);
    expect(samplePlanPayment(items, today)).not.toBeNull();
    expect(report(today, items).report.bnpl.some((f) => f.data.kind === "matched")).toBe(true);
    expect(report(today, []).report.bnpl.map((f) => f.data.kind)).toEqual(["unmatched"]);
  });

  it("is the same file for the same day", () => {
    expect(sampleStatementCsv("2026-12-15")).toBe(sampleStatementCsv("2026-12-15"));
    expect(sampleStatementCsv("2026-12-15").split("\r\n")[0]).toBe("Transaction Date,Post Date,Description,Category,Type,Amount,Memo");
  });
});
