import { describe, expect, it } from "vitest";
import type { DraftStorage } from "@/lib/check-draft";
import { clearImportPlan, IMPORT_PLAN_KEY, loadImportPlan, saveImportPlan } from "@/lib/import-draft";
import { planPrefill } from "@/lib/watchdog";

function memory(): DraftStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

const values = planPrefill(
  { kind: "unmatched", provider: "klarna", store: "Zara", amountCents: 2475, charges: [{ id: "t1", date: "2026-11-15", amountCents: 2475 }] },
  "2026-12-15",
);

describe("Add this plan's handoff", () => {
  it("hands the plan over until it's saved", () => {
    const s = memory();
    saveImportPlan(values, s);
    expect(loadImportPlan(s)).toEqual(values);
    expect(loadImportPlan(s)).toEqual(values);
    expect(values).toMatchObject({ provider: "klarna", merchant: "Zara", amount: "99.00", startDate: "2026-11-15" });
    clearImportPlan(s);
    expect(loadImportPlan(s)).toBeNull();
  });

  it("ignores anything it didn't write", () => {
    const s = memory();
    for (const bad of ["{", "null", "[]", JSON.stringify({ ...values, provider: "bank" }), JSON.stringify({ ...values, startDate: "soon" }), JSON.stringify({ ...values, amount: 5 })]) {
      s.data.set(IMPORT_PLAN_KEY, bad);
      expect(loadImportPlan(s), bad).toBeNull();
    }
    expect(loadImportPlan(null)).toBeNull();
  });
});
