import { describe, expect, it } from "vitest";
import {
  CHECK_DRAFT_KEY,
  clearCheckDraft,
  loadCheckDraft,
  saveCheckDraft,
  type DraftStorage,
} from "@/lib/check-draft";
import { defaultCheckValues } from "@/lib/simulate";

function memory(): DraftStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const VALUES = { ...defaultCheckValues("2026-12-05"), amount: "500" };

describe("the /check draft", () => {
  it("round-trips the form through tab storage", () => {
    const s = memory();
    saveCheckDraft(VALUES, s);
    expect(loadCheckDraft(s)).toEqual(VALUES);
    clearCheckDraft(s);
    expect(loadCheckDraft(s)).toBeNull();
  });

  it("is null when there's nothing saved or no storage", () => {
    expect(loadCheckDraft(memory())).toBeNull();
    expect(loadCheckDraft(null)).toBeNull();
    expect(() => saveCheckDraft(VALUES, null)).not.toThrow();
  });

  it("ignores anything it didn't write", () => {
    const s = memory();
    for (const raw of [
      "not json",
      "null",
      "42",
      JSON.stringify({ ...VALUES, provider: "bank" }),
      JSON.stringify({ ...VALUES, split: "pay_in_30" }),
      JSON.stringify({ ...VALUES, startDate: "12/05/2026" }),
      JSON.stringify({ ...VALUES, amount: 500 }),
      JSON.stringify({ ...VALUES, amount: "9".repeat(41) }),
    ]) {
      s.data.set(CHECK_DRAFT_KEY, raw);
      expect(loadCheckDraft(s)).toBeNull();
    }
  });

  it("survives storage that throws", () => {
    const broken: DraftStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => saveCheckDraft(VALUES, broken)).not.toThrow();
    expect(() => clearCheckDraft(broken)).not.toThrow();
    expect(loadCheckDraft(broken)).toBeNull();
  });

  it("keeps only the form's fields", () => {
    const s = memory();
    s.data.set(CHECK_DRAFT_KEY, JSON.stringify({ ...VALUES, extra: "x" }));
    expect(loadCheckDraft(s)).toEqual(VALUES);
  });
});
