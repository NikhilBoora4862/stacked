import { describe, expect, it } from "vitest";
import {
  EMPTY_PAY_SCHEDULE_FORM,
  frequencyLabel,
  isPastPayDate,
  payScheduleToFormValues,
  validatePayScheduleForm,
  type PayScheduleFormValues,
} from "@/lib/pay-schedule-form";

const valid: PayScheduleFormValues = {
  frequency: "biweekly",
  nextPayDate: "2026-12-04",
  takeHome: "1,100.50",
};

describe("validatePayScheduleForm", () => {
  it("builds a schedule in integer cents", () => {
    expect(validatePayScheduleForm(valid)).toEqual({
      ok: true,
      schedule: {
        frequency: "biweekly",
        nextPayDate: "2026-12-04",
        netPayCents: 110050,
      },
    });
  });

  it("accepts a leading $", () => {
    const r = validatePayScheduleForm({ ...valid, takeHome: "$800" });
    expect(r.ok && r.schedule.netPayCents).toBe(80000);
  });

  it("flags every empty field on a blank form", () => {
    const r = validatePayScheduleForm(EMPTY_PAY_SCHEDULE_FORM);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual(["nextPayDate", "takeHome"]);
    }
  });

  it.each(["0", "0.00", "abc", "12.345", "-50"])(
    "rejects take-home %s",
    (takeHome) => {
      const r = validatePayScheduleForm({ ...valid, takeHome });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.takeHome).toBeDefined();
    },
  );

  it("rejects impossible dates", () => {
    const r = validatePayScheduleForm({ ...valid, nextPayDate: "2026-02-30" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.nextPayDate).toBeDefined();
  });

  it("rejects an unknown frequency", () => {
    const r = validatePayScheduleForm({
      ...valid,
      frequency: "daily" as PayScheduleFormValues["frequency"],
    });
    expect(r.ok).toBe(false);
  });

  it("allows a past payday (the schedule rolls forward)", () => {
    expect(
      validatePayScheduleForm({ ...valid, nextPayDate: "2026-01-02" }).ok,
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
    expect(validatePayScheduleForm(values)).toEqual({ ok: true, schedule });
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
