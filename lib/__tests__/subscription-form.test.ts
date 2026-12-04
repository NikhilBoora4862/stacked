import { describe, expect, it } from "vitest";
import {
  defaultSubscriptionValues,
  subscriptionToFormValues,
  validatePriceChange,
  validateSubscriptionForm,
  type SubscriptionFormValues,
} from "@/lib/subscription-form";
import type { Subscription } from "@/lib/types";

const TODAY = "2026-12-03";
const META = { id: "s1", createdAt: "2026-12-03T12:00:00.000Z" };

const values = (v: Partial<SubscriptionFormValues> = {}): SubscriptionFormValues => ({
  ...defaultSubscriptionValues(TODAY),
  name: "Netflix",
  price: "15.49",
  ...v,
});

const existing: Subscription = {
  id: "s1",
  name: "Spotify Premium",
  priceCents: 1199,
  cycle: "monthly",
  nextRenewal: "2026-12-15",
  status: "active",
  category: "music",
  priceHistory: [
    { date: "2025-10-01", priceCents: 1099 },
    { date: "2026-11-20", priceCents: 1199 },
  ],
  createdAt: "2025-10-01T12:00:00.000Z",
};

describe("defaultSubscriptionValues", () => {
  it("starts monthly and active, renewing in 30 days", () => {
    expect(defaultSubscriptionValues(TODAY)).toMatchObject({
      cycle: "monthly",
      status: "active",
      nextRenewal: "2027-01-02",
      trialEnd: "2026-12-10",
    });
  });
});

describe("validateSubscriptionForm", () => {
  it("builds a new subscription with its first price dated today", () => {
    const r = validateSubscriptionForm(values({ notes: "  Shared  " }), META, TODAY);
    expect(r).toEqual({
      ok: true,
      subscription: {
        id: "s1",
        name: "Netflix",
        priceCents: 1549,
        cycle: "monthly",
        nextRenewal: "2027-01-02",
        status: "active",
        category: "streaming",
        notes: "Shared",
        priceHistory: [{ date: TODAY, priceCents: 1549 }],
        createdAt: META.createdAt,
      },
    });
  });

  it("asks for a name, a price and a renewal date", () => {
    const r = validateSubscriptionForm(
      values({ name: " ", price: "0", nextRenewal: "" }),
      META,
      TODAY,
    );
    expect(r).toEqual({
      ok: false,
      errors: {
        name: "Enter a name, like Netflix.",
        price: "Enter a price, like 15.49.",
        nextRenewal: "Pick the next renewal date.",
      },
    });
  });

  it("refuses prices with more than two decimals and dates more than a year out", () => {
    const r = validateSubscriptionForm(
      values({ price: "1.999", nextRenewal: "2028-01-01" }),
      META,
      TODAY,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.price).toBeDefined();
      expect(r.errors.nextRenewal).toBe("Pick a date within the next year.");
    }
  });

  it("makes a trial's first charge the day it ends", () => {
    const r = validateSubscriptionForm(
      values({ status: "trial", trialEnd: "2026-12-06", nextRenewal: "" }),
      META,
      TODAY,
    );
    expect(r).toMatchObject({
      ok: true,
      subscription: { status: "trial", trialEnd: "2026-12-06", nextRenewal: "2026-12-06" },
    });
    expect(
      validateSubscriptionForm(values({ status: "trial", trialEnd: "" }), META, TODAY),
    ).toMatchObject({ ok: false, errors: { trialEnd: "Pick the day the trial ends." } });
  });

  it("needs no renewal date for a cancelled subscription", () => {
    const r = validateSubscriptionForm(values({ status: "cancelled", nextRenewal: "" }), META, TODAY);
    expect(r).toMatchObject({ ok: true, subscription: { status: "cancelled", nextRenewal: TODAY } });
    const edited = validateSubscriptionForm(
      { ...subscriptionToFormValues(existing, TODAY), status: "cancelled", nextRenewal: "" },
      existing,
      TODAY,
      existing,
    );
    expect(edited).toMatchObject({ ok: true, subscription: { nextRenewal: "2026-12-15" } });
  });

  it("corrects the current price on an edit, keeping the history's dates", () => {
    const r = validateSubscriptionForm(
      { ...subscriptionToFormValues(existing, TODAY), price: "12.49" },
      existing,
      TODAY,
      existing,
    );
    expect(r).toMatchObject({
      ok: true,
      subscription: {
        priceCents: 1249,
        priceHistory: [
          { date: "2025-10-01", priceCents: 1099 },
          { date: "2026-11-20", priceCents: 1249 },
        ],
      },
    });
    // The record passed in is untouched.
    expect(existing.priceHistory[1].priceCents).toBe(1199);
  });

  it("round-trips an existing subscription through the form", () => {
    const r = validateSubscriptionForm(
      subscriptionToFormValues(existing, TODAY),
      existing,
      TODAY,
      existing,
    );
    expect(r).toEqual({ ok: true, subscription: existing });
  });
});

describe("validatePriceChange", () => {
  it("returns the new price with the change it makes", () => {
    expect(validatePriceChange({ price: "13.99", date: TODAY }, existing, TODAY)).toEqual({
      ok: true,
      priceCents: 1399,
      date: TODAY,
      change: {
        fromCents: 1199,
        toCents: 1399,
        date: TODAY,
        percent: 16.7,
        perYearCents: 2400,
      },
    });
  });

  it("refuses the same price, a future date and a date before the last change", () => {
    expect(validatePriceChange({ price: "11.99", date: TODAY }, existing, TODAY)).toMatchObject({
      ok: false,
      errors: { price: "That's the price it has now." },
    });
    expect(validatePriceChange({ price: "12.99", date: "2026-12-04" }, existing, TODAY)).toMatchObject({
      ok: false,
      errors: { date: "Pick today or an earlier day." },
    });
    expect(validatePriceChange({ price: "12.99", date: "2026-11-01" }, existing, TODAY)).toMatchObject({
      ok: false,
      errors: { date: "Pick a day after the last price change." },
    });
    expect(validatePriceChange({ price: "", date: "" }, existing, TODAY)).toMatchObject({
      ok: false,
      errors: {
        price: "Enter the new price, like 17.99.",
        date: "Pick the day the new price started.",
      },
    });
  });
});
