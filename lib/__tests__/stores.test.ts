import { describe, expect, it } from "vitest";
import { COMMON_STORES, storeSuggestions } from "@/lib/stores";
import {
  applyProviderPreset,
  defaultFormValues,
  hasMoreDetails,
  moreDetailsSummary,
} from "@/lib/plan-form";

describe("storeSuggestions", () => {
  it("suggests nothing until something is typed", () => {
    expect(storeSuggestions("", ["Nike"])).toEqual([]);
    expect(storeSuggestions("   ", ["Nike"])).toEqual([]);
  });

  it("puts your own stores first, then the common ones", () => {
    expect(storeSuggestions("s", ["Sneaker Shack"]).slice(0, 2)).toEqual(["Sneaker Shack", "Sephora"]);
  });

  it("lists starts-with (of the name or any word) before contains", () => {
    expect(storeSuggestions("ta", [])).toEqual(["Target", "Ulta Beauty"]);
    // "Outfitters" is a word of Urban Outfitters.
    expect(storeSuggestions("out", [])).toEqual(["Urban Outfitters"]);
  });

  it("ignores case and lists each store once, as you first spelled it", () => {
    expect(storeSuggestions("NIK", ["nike", "Nike "])).toEqual(["nike"]);
  });

  it("doesn't suggest exactly what's already typed", () => {
    expect(storeSuggestions("Zara", [])).toEqual([]);
    expect(storeSuggestions("zara", ["Zara Home"])).toEqual(["Zara Home"]);
  });

  it("matches punctuation in names", () => {
    expect(storeSuggestions("h&", [])).toEqual(["H&M"]);
    expect(storeSuggestions("macy", [])).toEqual(["Macy's"]);
  });

  it("keeps free text free: an unknown store just gets no suggestions", () => {
    expect(storeSuggestions("Joe's Bikes", [])).toEqual([]);
  });

  it("stops at the limit", () => {
    expect(storeSuggestions("a", [], 6)).toHaveLength(6);
    expect(storeSuggestions("a", [], 0)).toEqual([]);
    expect(new Set(COMMON_STORES).size).toBe(COMMON_STORES.length);
  });
});

describe("More details", () => {
  const blank = defaultFormValues("2026-12-03");

  it("starts closed for a plan that matches its provider's preset", () => {
    expect(hasMoreDetails(blank)).toBe(false);
    expect(hasMoreDetails(applyProviderPreset(blank, "affirm"))).toBe(false);
  });

  it("starts open for a note, a changed plan type or a changed first payment", () => {
    expect(hasMoreDetails({ ...blank, notes: "Birthday gift" })).toBe(true);
    expect(hasMoreDetails({ ...blank, notes: "   " })).toBe(false);
    expect(hasMoreDetails({ ...blank, planType: "pay_in_30" })).toBe(true);
    expect(hasMoreDetails({ ...blank, firstPaymentAtPurchase: false })).toBe(true);
    // The switch only shows for Pay in 4; elsewhere it doesn't count.
    const affirm = applyProviderPreset(blank, "affirm");
    expect(hasMoreDetails({ ...affirm, firstPaymentAtPurchase: true })).toBe(false);
  });

  it("sums up what's behind it in a line", () => {
    expect(moreDetailsSummary(blank)).toBe("Pay in 4, first payment at checkout");
    expect(moreDetailsSummary({ ...blank, firstPaymentAtPurchase: false, notes: "x" })).toBe(
      "Pay in 4, first payment in 2 weeks, a note",
    );
    expect(moreDetailsSummary(applyProviderPreset(blank, "affirm"))).toBe("Monthly");
    expect(moreDetailsSummary({ ...blank, planType: "pay_in_30" })).toBe("Pay in 30 days");
  });
});
