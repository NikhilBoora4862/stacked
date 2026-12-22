import { describe, expect, it } from "vitest";
import { demoItems } from "@/lib/demo";
import { ACTION_LABELS, coverageText, dismissedText, findingAction, type AnyFinding } from "@/lib/import-report";
import { sampleStatementCsv } from "@/lib/sample-statement";
import { readStatement } from "@/lib/statement";
import type { Subscription } from "@/lib/types";
import { buildReport } from "@/lib/watchdog";

const today = "2026-12-15";
const { items } = demoItems(today);
const read = readStatement(sampleStatementCsv(today, items));
if (read.status !== "ok") throw new Error("sample");
const report = (subscriptions: Subscription[] = []) =>
  buildReport({ transactions: read.transactions, subscriptions, plans: items, dismissed: [], today });

describe("what each finding offers", () => {
  const r = report();
  const all: AnyFinding[] = [...r.untracked, ...r.hikes, ...r.trials, ...r.look, ...r.bnpl];
  const action = (f: AnyFinding) => findingAction(f, r, today);

  it("a subscription you aren't tracking: Add to Subscriptions, filled in", () => {
    const netflix = r.untracked.find((f) => f.title === "Netflix")!;
    expect(action(netflix)).toEqual({
      kind: "add-subscription",
      values: expect.objectContaining({ name: "Netflix", price: "17.99", cycle: "monthly", category: "streaming" }),
    });
    const a = action(netflix);
    expect(a?.kind === "add-subscription" && a.values.nextRenewal >= today).toBe(true);
  });

  it("a price rise on something not tracked: add it at the new price; tracked: nothing but This is normal", () => {
    expect(action(r.hikes[0])).toMatchObject({ kind: "add-subscription", values: { name: "Netflix", price: "17.99" } });
    const tracked = report([
      { id: "s", name: "Netflix", priceCents: 1799, cycle: "monthly", nextRenewal: "2027-01-14", status: "active", isTrial: false, category: "streaming", priceHistory: [], createdAt: "2026-01-01T00:00:00.000Z" } as Subscription,
    ]);
    expect(tracked.untracked.map((f) => f.title)).not.toContain("Netflix");
    expect(findingAction(tracked.hikes[0], tracked, today)).toBeNull();
  });

  it("a trial: add it at full price", () => {
    expect(action(r.trials[0])).toMatchObject({ kind: "add-subscription", values: { name: "Headspace", price: "12.99" } });
  });

  it("worth a look: only This is normal", () => {
    expect(r.look.map(action)).toEqual([null, null, null, null]);
  });

  it("Buy Now, Pay Later: Mark paid when a plan matches, Add this plan when none does", () => {
    const matched = r.bnpl.find((f) => f.data.kind === "matched")!;
    expect(action(matched)).toEqual({ kind: "mark-paid", planId: "demo-sneakers", index: 1 });
    const unmatched = r.bnpl.find((f) => f.data.kind === "unmatched")!;
    expect(action(unmatched)).toMatchObject({ kind: "add-plan", values: { provider: "klarna", merchant: "Zara", amount: "99.00" } });
  });

  it("labels say what they do, with no judgment words", () => {
    expect(Object.values(ACTION_LABELS)).toEqual(["Add to Subscriptions", "Add this plan", "Add this loan", "Add this card", "Mark paid"]);
    expect(all.length).toBe(11);
  });
});

describe("the report's lines", () => {
  it("says what the statements cover and how many are hidden", () => {
    expect(coverageText({ from: "2026-07-13", to: "2026-12-14" }, today)).toBe("Your statements cover Jul 13 to Dec 14.");
    expect(coverageText({ from: "2025-12-01", to: "2026-01-05" }, today)).toBe("Your statements cover Dec 1, 2025 to Jan 5.");
    expect(coverageText({ from: null, to: null }, today)).toBeNull();
    expect(dismissedText(0)).toBeNull();
    expect(dismissedText(1)).toBe("1 finding you marked normal isn't shown.");
    expect(dismissedText(3)).toBe("3 findings you marked normal aren't shown.");
  });
});
