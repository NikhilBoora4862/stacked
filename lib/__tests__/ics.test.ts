import { describe, expect, it } from "vitest";
import { demoItems, demoSubscriptions } from "@/lib/demo";
import {
  alarmTrigger,
  buildCalendar,
  calendarEvents,
  escapeText,
  exportedMessage,
  foldLine,
  icsFileName,
  icsTimestamp,
  ICS_PRODID,
  IMPORT_REMINDER_UID,
  importReminderEvent,
  paymentUid,
  renewalUid,
  serializeCalendar,
  TRIAL_ALARM_DAYS,
  trialEndUid,
} from "@/lib/ics";
import { paymentsForPlan } from "@/lib/plan-payments";
import type { Payment, Plan, Subscription } from "@/lib/types";

const TODAY = "2026-12-05";
const NOW = new Date("2026-12-05T17:15:30.123Z");
const bytes = (s: string) => new TextEncoder().encode(s).length;

function plan(fields: Partial<Plan> = {}): Plan {
  return {
    id: "p1",
    provider: "klarna",
    merchant: "Nike",
    purchaseCents: 14000,
    planType: "pay_in_4",
    startDate: "2026-11-21",
    installmentCount: 4,
    firstPaymentAtPurchase: true,
    createdAt: "2026-11-21T12:00:00.000Z",
    ...fields,
  };
}

function withStatus(p: Plan, paid: number[] = []) {
  return {
    plan: p,
    payments: paymentsForPlan(
      p,
      paid.map((index) => ({ planId: p.id, index, status: "paid" as const, paidAt: "2026-11-21" })),
    ),
  };
}

function sub(fields: Partial<Subscription> = {}): Subscription {
  return {
    id: "s1",
    name: "Netflix",
    priceCents: 1549,
    cycle: "monthly",
    nextRenewal: "2026-12-06",
    status: "active",
    isTrial: false,
    category: "streaming",
    priceHistory: [{ date: "2026-01-06", priceCents: 1549 }],
    createdAt: "2026-01-06T12:00:00.000Z",
    ...fields,
  };
}

/** The file's lines with folding undone. */
function unfold(text: string): string[] {
  return text.replace(/\r\n /g, "").split("\r\n").filter(Boolean);
}

describe("escapeText", () => {
  it("escapes backslash, semicolon, comma and newlines", () => {
    expect(escapeText("a\\b;c,d")).toBe("a\\\\b\\;c\\,d");
    expect(escapeText("one\ntwo\r\nthree\rfour")).toBe("one\\ntwo\\nthree\\nfour");
  });

  it("escapes the backslash first, so it isn't doubled again", () => {
    expect(escapeText("\\,")).toBe("\\\\\\,");
  });

  it("drops control characters TEXT can't hold, keeping tabs (allowed whitespace)", () => {
    expect(escapeText("tab\there\u0007\u0000")).toBe("tab\there");
    expect(escapeText("Café · $35.00: done")).toBe("Café · $35.00: done");
  });
});

describe("foldLine", () => {
  it("leaves a line of 75 octets alone", () => {
    const line = "X".repeat(75);
    expect(foldLine(line)).toBe(line);
  });

  it("folds longer lines at 75 octets, continuations starting with one space", () => {
    const line = "A".repeat(200);
    const parts = foldLine(line).split("\r\n");
    // 75, then a space and 74, then a space and the last 51.
    expect(parts.map(bytes)).toEqual([75, 75, 52]);
    expect(parts.slice(1).every((p) => p.startsWith(" ") && !p.startsWith("  "))).toBe(true);
    expect(parts[0] + parts.slice(1).map((p) => p.slice(1)).join("")).toBe(line);
  });

  it("counts octets, not characters, and never splits a character", () => {
    // "·" is 2 bytes, "é" is 2, "🛍" is 4.
    const line = `SUMMARY:${"é".repeat(40)}🛍${"·".repeat(30)}`;
    const parts = foldLine(line).split("\r\n");
    for (const p of parts) expect(bytes(p)).toBeLessThanOrEqual(75);
    expect(parts.join("").includes("�")).toBe(false);
    expect(parts[0] + parts.slice(1).map((p) => p.slice(1)).join("")).toBe(line);
  });
});

describe("dates and alarms", () => {
  it("stamps in UTC with no milliseconds", () => {
    expect(icsTimestamp(NOW)).toBe("20261205T171530Z");
  });

  it("rings at 9 AM the day before, or two days before", () => {
    expect(alarmTrigger(1)).toBe("-PT15H");
    expect(alarmTrigger(2)).toBe("-P1DT15H");
    expect(alarmTrigger(3)).toBe("-P2DT15H");
    expect(alarmTrigger(1, 0)).toBe("-P1D");
    expect(alarmTrigger(0)).toBe("PT9H");
  });

  it("names the file by the day", () => {
    expect(icsFileName(TODAY)).toBe("stacked-payments-2026-12-05.ics");
  });
});

describe("calendarEvents", () => {
  it("makes one event per unpaid installment, titled provider · store amount", () => {
    const events = calendarEvents({
      items: [withStatus(plan(), [0])],
      subscriptions: [],
      today: TODAY,
    });
    expect(events.map((e) => [e.date, e.summary])).toEqual([
      ["2026-12-05", "Klarna · Nike $35.00"],
      ["2026-12-19", "Klarna · Nike $35.00"],
      ["2027-01-02", "Klarna · Nike $35.00"],
    ]);
    expect(events[0].description).toMatch(/^Payment 2 of 4 for Nike with Klarna, \$35\.00\.\n/);
    expect(events[0].description).toContain("your calendar won't update on its own");
    expect(events.every((e) => e.alarmDaysBefore === 1)).toBe(true);
  });

  it("keeps missed payments (still unpaid) and leaves paid ones out", () => {
    const p = plan();
    const payments: Payment[] = paymentsForPlan(p, [
      { planId: p.id, index: 0, status: "missed" },
      { planId: p.id, index: 1, status: "paid", paidAt: "2026-12-05" },
    ]);
    const events = calendarEvents({ items: [{ plan: p, payments }], subscriptions: [], today: TODAY });
    expect(events.map((e) => e.uid)).toEqual([paymentUid("p1", 0), paymentUid("p1", 2), paymentUid("p1", 3)]);
  });

  it("calls a pay-in-30 payment a single payment", () => {
    const events = calendarEvents({
      items: [withStatus(plan({ planType: "pay_in_30", installmentCount: 1, firstPaymentAtPurchase: false, provider: "zip", merchant: "Best Buy", purchaseCents: 22999 }))],
      subscriptions: [],
      today: TODAY,
    });
    expect(events).toHaveLength(1);
    expect(events[0].summary).toBe("Zip · Best Buy $229.99");
    expect(events[0].description.startsWith("Single payment for Best Buy with Zip")).toBe(true);
  });

  it("adds each subscription renewal for the next year", () => {
    const events = calendarEvents({ items: [], subscriptions: [sub()], today: TODAY });
    expect(events).toHaveLength(12); // Dec 6 to Nov 6
    expect(events[0]).toMatchObject({
      date: "2026-12-06",
      summary: "Subscription · Netflix $15.49",
      uid: renewalUid("s1", "2026-12-06"),
      alarmDaysBefore: 1,
    });
    expect(events[11].date).toBe("2027-11-06");
  });

  it("leaves paused and cancelled subscriptions out", () => {
    const events = calendarEvents({
      items: [],
      subscriptions: [sub({ status: "paused" }), sub({ id: "s2", status: "cancelled" })],
      today: TODAY,
    });
    expect(events).toEqual([]);
  });

  it("sorts by date", () => {
    const events = calendarEvents({
      items: [withStatus(plan())],
      subscriptions: [sub({ nextRenewal: "2026-12-10" })],
      today: TODAY,
    });
    const dates = events.map((e) => e.date);
    expect(dates).toEqual([...dates].sort());
  });
});

describe("free trials", () => {
  const disney = sub({
    id: "disney",
    name: "Disney+",
    priceCents: 1399,
    nextRenewal: "2026-12-07",
    isTrial: true,
    trialEndsOn: "2026-12-07",
    priceAfterTrial: 1399,
  });

  it("marks the day a trial ends, with a reminder 2 days before at 9 AM", () => {
    const events = calendarEvents({ items: [], subscriptions: [disney], today: TODAY });
    expect(events[0]).toEqual({
      uid: "trial-disney-20261207@stackedtracker.vercel.app",
      date: "2026-12-07",
      summary: "Trial ends · Disney+ $13.99",
      description:
        "The Disney+ free trial ends today, then $13.99 a month unless it's cancelled.\nExport again after you change plans; your calendar won't update on its own.",
      alarmDaysBefore: TRIAL_ALARM_DAYS,
    });
    expect(TRIAL_ALARM_DAYS).toBe(2);
    // One event that day, not a trial end and a renewal; later months renew.
    expect(events.filter((e) => e.date === "2026-12-07")).toHaveLength(1);
    expect(events[1]).toMatchObject({
      uid: renewalUid("disney", "2027-01-07"),
      summary: "Subscription · Disney+ $13.99",
      alarmDaysBefore: 1,
    });
  });

  it("writes the 2-day alarm into the file", () => {
    const file = buildCalendar({
      items: [],
      subscriptions: [disney],
      today: TODAY,
      now: new Date("2026-12-05T17:00:00Z"),
    });
    const event = unfold(file).join("\n").split("BEGIN:VEVENT")[1];
    expect(event).toContain("UID:trial-disney-20261207@stackedtracker.vercel.app");
    expect(event).toContain("TRIGGER:-P1DT15H");
  });

  it("gives a trial's end the same UID on every export, apart from its renewals", () => {
    expect(trialEndUid("disney", "2026-12-07")).toBe(trialEndUid("disney", "2026-12-07"));
    expect(trialEndUid("disney", "2026-12-07")).not.toBe(renewalUid("disney", "2026-12-07"));
    const first = calendarEvents({ items: [], subscriptions: [disney], today: TODAY });
    const later = calendarEvents({ items: [], subscriptions: [disney], today: "2026-12-06" });
    expect(later[0].uid).toBe(first[0].uid);
  });

  it("leaves out a trial that has ended, or was cancelled or paused", () => {
    const ended = { ...disney, trialEndsOn: "2026-12-01", nextRenewal: "2026-12-01" };
    const events = calendarEvents({ items: [], subscriptions: [ended], today: TODAY });
    expect(events.some((e) => e.uid.startsWith("trial-"))).toBe(false);
    for (const status of ["paused", "cancelled"] as const) {
      expect(
        calendarEvents({ items: [], subscriptions: [{ ...disney, status }], today: TODAY }),
      ).toEqual([]);
    }
  });
});

describe("UIDs", () => {
  it("are plan id + installment index, unique, and the same on every export", () => {
    const input = { items: demoItems(TODAY).items, subscriptions: demoSubscriptions(TODAY), today: TODAY };
    const a = calendarEvents(input).map((e) => e.uid);
    const b = calendarEvents(input).map((e) => e.uid);
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(a.length);
    expect(a).toContain("plan-demo-sneakers-3@stackedtracker.vercel.app");
  });

  it("don't change when the export time does, or when an earlier payment is paid", () => {
    const before = buildCalendar({ items: [withStatus(plan())], subscriptions: [], today: TODAY, now: NOW });
    const later = buildCalendar({
      items: [withStatus(plan(), [0, 1])],
      subscriptions: [],
      today: "2026-12-20",
      now: new Date("2026-12-20T09:00:00Z"),
    });
    const uids = (t: string) => unfold(t).filter((l) => l.startsWith("UID:"));
    expect(uids(later)).toEqual(uids(before).slice(2));
  });

  it("a renewal keeps its UID from one export to the next", () => {
    const first = calendarEvents({ items: [], subscriptions: [sub()], today: TODAY });
    const next = calendarEvents({ items: [], subscriptions: [sub()], today: "2027-01-10" });
    expect(next.find((e) => e.date === "2027-02-06")?.uid).toBe(
      first.find((e) => e.date === "2027-02-06")?.uid,
    );
  });
});

describe("the file", () => {
  const text = buildCalendar({
    items: [withStatus(plan({ merchant: "H&M; Kids, Teens\\Shoes and a very long store name that goes on" }))],
    subscriptions: [sub()],
    today: TODAY,
    now: NOW,
  });

  it("uses CRLF line endings and ends with one", () => {
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(text.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });

  it("never has a line over 75 octets", () => {
    for (const line of text.split("\r\n")) expect(bytes(line)).toBeLessThanOrEqual(75);
    expect(text).toContain("\r\n "); // the long summary was folded
  });

  it("is one VCALENDAR with the PRODID, version 2.0, and balanced blocks", () => {
    const lines = unfold(text);
    expect(lines[0]).toBe("BEGIN:VCALENDAR");
    expect(lines).toContain("VERSION:2.0");
    expect(lines).toContain(`PRODID:${ICS_PRODID}`);
    expect(ICS_PRODID).toBe("-//Stacked//EN");
    expect(lines.at(-1)).toBe("END:VCALENDAR");
    const count = (s: string) => lines.filter((l) => l === s).length;
    expect(count("BEGIN:VEVENT")).toBe(4 + 12);
    expect(count("END:VEVENT")).toBe(count("BEGIN:VEVENT"));
    expect(count("BEGIN:VALARM")).toBe(count("BEGIN:VEVENT"));
    expect(count("END:VALARM")).toBe(count("BEGIN:VALARM"));
  });

  it("writes all-day events with a reminder at 9 AM the day before", () => {
    const lines = unfold(text);
    const start = lines.indexOf("BEGIN:VEVENT");
    const event = lines.slice(start, lines.indexOf("END:VEVENT", start) + 1);
    expect(event).toEqual([
      "BEGIN:VEVENT",
      "UID:plan-p1-0@stackedtracker.vercel.app",
      "DTSTAMP:20261205T171530Z",
      "DTSTART;VALUE=DATE:20261121",
      "DTEND;VALUE=DATE:20261122",
      "SUMMARY:Klarna · H&M\\; Kids\\, Teens\\\\Shoes and a very long store name that goes on $35.00",
      expect.stringMatching(/^DESCRIPTION:Payment 1 of 4 for .*\\n.*won't update on its own\.$/),
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      expect.stringMatching(/^DESCRIPTION:Klarna · /),
      "TRIGGER:-PT15H",
      "END:VALARM",
      "END:VEVENT",
    ]);
  });

  it("an event ends the next day, across a month and a year", () => {
    const lines = unfold(serializeCalendar([{ uid: "u", date: "2026-12-31", summary: "s", description: "d", alarmDaysBefore: 1 }], NOW));
    expect(lines).toContain("DTSTART;VALUE=DATE:20261231");
    expect(lines).toContain("DTEND;VALUE=DATE:20270101");
  });

  it("an empty calendar is still a valid file", () => {
    const lines = unfold(serializeCalendar([], NOW));
    expect(lines[0]).toBe("BEGIN:VCALENDAR");
    expect(lines.at(-1)).toBe("END:VCALENDAR");
    expect(lines).not.toContain("BEGIN:VEVENT");
  });
});

describe("messages", () => {
  it("counts what was downloaded", () => {
    expect(exportedMessage(1)).toBe("Downloaded 1 event. Open the file to add it to your calendar.");
    expect(exportedMessage(14)).toBe("Downloaded 14 events. Open the file to add them to your calendar.");
  });
});

describe("the monthly Import your statement reminder", () => {
  it("is off unless asked for", () => {
    const text = buildCalendar({ items: [], subscriptions: [], today: "2026-12-15", now: new Date("2026-12-15T12:00:00Z") });
    expect(text).not.toContain("Import your statement");
    expect(text).not.toContain("RRULE");
  });

  it("repeats every month from the 1st of next month, with a reminder at 9 AM that day", () => {
    const event = importReminderEvent("2026-12-15");
    expect(event).toMatchObject({ uid: IMPORT_REMINDER_UID, date: "2027-01-01", summary: "Import your statement", rrule: "FREQ=MONTHLY" });
    expect(importReminderEvent("2027-01-31").date).toBe("2027-02-01");
    const text = buildCalendar({
      items: [],
      subscriptions: [],
      today: "2026-12-15",
      now: new Date("2026-12-15T12:00:00Z"),
      importReminder: true,
    });
    const lines = text.split("\r\n");
    expect(lines).toContain("SUMMARY:Import your statement");
    expect(lines).toContain("DTSTART;VALUE=DATE:20270101");
    expect(lines).toContain("RRULE:FREQ=MONTHLY");
    expect(lines).toContain("TRIGGER:PT9H");
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(text).toMatch(/nothing is uploaded/);
  });
});
