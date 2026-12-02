import { describe, expect, it } from "vitest";
import {
  EMPTY_PAY_SCHEDULE_FORM,
  frequencyLabel,
  isPastPayDate,
  payScheduleToFormValues,
  validatePayScheduleForm,
  type PayScheduleFormValues,
} from "@/lib/pay-schedule-form";

const TODAY = "2026-12-01";

const valid: PayScheduleFormValues = {
  frequency: "biweekly",
  nextPayDate: "2026-12-04",
  takeHome: "1,100.50",
};

describe("validatePayScheduleForm", () => {
  it("builds a schedule in integer cents", () => {
    expect(validatePayScheduleForm(valid, TODAY)).toEqual({
      ok: true,
      schedule: {
        frequency: "biweekly",
        nextPayDate: "2026-12-04",
        netPayCents: 110050,
      },
    });
  });

  it("accepts a leading $", () => {
    const r = validatePayScheduleForm({ ...valid, takeHome: "$800" }, TODAY);
    expect(r.ok && r.schedule.netPayCents).toBe(80000);
  });

  it("flags every empty field on a blank form", () => {
    const r = validatePayScheduleForm(EMPTY_PAY_SCHEDULE_FORM, TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual(["nextPayDate", "takeHome"]);
    }
  });

  it.each(["0", "0.00", "abc", "12.345", "-50"])(
    "rejects take-home %s",
    (takeHome) => {
      const r = validatePayScheduleForm({ ...valid, takeHome }, TODAY);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.takeHome).toBeDefined();
    },
  );

  it("rejects impossible dates", () => {
    const r = validatePayScheduleForm({ ...valid, nextPayDate: "2026-02-30" }, TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.nextPayDate).toBeDefined();
  });

  it("rejects an unknown frequency", () => {
    const r = validatePayScheduleForm(
      { ...valid, frequency: "daily" as PayScheduleFormValues["frequency"] },
      TODAY,
    );
    expect(r.ok).toBe(false);
  });

  it.each([
    ["9999-12-31", "Pick a date within the next year."],
    ["2027-12-02", "Pick a date within the next year."],
    ["1999-12-31", "Pick a date in 2000 or later."],
  ])("rejects a payday of %s (dates it can't show)", (nextPayDate, message) => {
    const r = validatePayScheduleForm({ ...valid, nextPayDate }, TODAY);
    expect(!r.ok && r.errors.nextPayDate).toBe(message);
  });

  it("caps take-home pay at $1,000,000, like a plan's amount", () => {
    const r = validatePayScheduleForm({ ...valid, takeHome: "1000000.01" }, TODAY);
    expect(!r.ok && r.errors.takeHome).toBe("That amount looks too large.");
    expect(
      validatePayScheduleForm({ ...valid, takeHome: "1,000,000" }, TODAY).ok,
    ).toBe(true);
  });

  it("accepts a payday exactly a year ahead", () => {
    expect(
      validatePayScheduleForm({ ...valid, nextPayDate: "2027-12-01" }, TODAY).ok,
    ).toBe(true);
  });

  it("allows a past payday (the schedule rolls forward)", () => {
    expect(
      validatePayScheduleForm({ ...valid, nextPayDate: "2026-01-02" }, TODAY).ok,
    ).toBe(true);
  });
});

describe("payScheduleToFormValues", () => {
  it("round-trips through validation", () => {
    const schedule = {
      frequency: "semimonthly" as const,
      nextPayDate: "2026-12-15",
      netPayCents: 95005,
    };
    const values = payScheduleToFormValues(schedule);
    expect(values.takeHome).toBe("950.05");
    expect(validatePayScheduleForm(values, TODAY)).toEqual({ ok: true, schedule });
  });
});

describe("isPastPayDate / frequencyLabel", () => {
  it("is true only for valid dates before today", () => {
    expect(isPastPayDate("2026-11-29", "2026-11-30")).toBe(true);
    expect(isPastPayDate("2026-11-30", "2026-11-30")).toBe(false);
    expect(isPastPayDate("", "2026-11-30")).toBe(false);
  });

  it("labels frequencies", () => {
    expect(frequencyLabel("biweekly")).toBe("Every 2 weeks");
  });
});
