import { addDaysISO, addMonthsISO } from "./dates";
import { dueItems, ESTIMATE_NOTE, yearAhead } from "./debts";
import { formatCents } from "./format";
import { CALENDAR_EXPORT_NOTE } from "./messages";
import { providerLabel } from "./plan-form";
import { formatPrice, upcomingRenewals } from "./subscriptions";
import type { Bill, Debt, ISODate, Payment, Plan, Subscription } from "./types";

/*
 * "Add to calendar": an iCalendar file (RFC 5545) of every unpaid payment
 * and the coming year's subscription renewals, loan payments and bills, built on the device and
 * downloaded. Pure: the caller passes `today` and the export time.
 *
 * - Lines end in CRLF and are folded at 75 octets (UTF-8 bytes, never
 *   inside a character), continuation lines starting with one space.
 * - TEXT values escape backslash, semicolon, comma and newlines.
 * - Each event is all-day (DATE values) with a reminder at 9 AM the day
 *   before, and a UID that stays the same from one export to the next
 *   (plan id + installment index), so importing again updates events
 *   instead of adding copies.
 */

export const ICS_PRODID = "-//Stacked//EN";
/** The domain in every UID, so they're unique to this app. */
const UID_DOMAIN = "stackedtracker.vercel.app";
/** Where the import reminder points. */
const IMPORT_URL = `https://${UID_DOMAIN}/import`;
/** Subscription renewals are listed this far ahead. */
export const RENEWAL_DAYS = 365;
/** Reminders go off at 9 AM. */
const ALARM_HOUR = 9;

const EXPORT_AGAIN_NOTE = CALENDAR_EXPORT_NOTE;

export const NOTHING_TO_EXPORT =
  "Nothing to add: no unpaid payments, and no renewals, loan payments or bills in the next year.";

/** "Downloaded 14 events. Open the file to add them to your calendar." */
export function exportedMessage(count: number): string {
  return `Downloaded ${count} ${count === 1 ? "event" : "events"}. Open the file to add ${count === 1 ? "it" : "them"} to your calendar.`;
}

export interface IcsEvent {
  uid: string;
  /** The all-day event's date. */
  date: ISODate;
  summary: string;
  description: string;
  /** The reminder: this many days before, at 9 AM (0: 9 AM that day). */
  alarmDaysBefore: number;
  /** Repeats: an RRULE value ("FREQ=MONTHLY"). One-off when absent. */
  rrule?: string;
}

/** The monthly "Import your statement" reminder's UID: one event, the same on every export. */
export const IMPORT_REMINDER_UID = `import-reminder@${UID_DOMAIN}`;

/**
 * The optional monthly reminder to import a statement: an all-day event
 * on the 1st of next month that repeats every month, with a reminder at
 * 9 AM that day. Off unless asked for (a checkbox in the export).
 */
export function importReminderEvent(today: ISODate): IcsEvent {
  const first = addMonthsISO(`${today.slice(0, 7)}-01`, 1);
  return {
    uid: IMPORT_REMINDER_UID,
    date: first,
    summary: "Import your statement",
    description: `Download last month's statement as CSV from your bank or card and import it in Stacked: ${IMPORT_URL}. It's read in your browser; nothing is uploaded.`,
    alarmDaysBefore: 0,
    rrule: "FREQ=MONTHLY",
  };
}

/** "stacked-payments-2026-12-05.ics". */
export function icsFileName(today: ISODate): string {
  return `stacked-payments-${today}.ics`;
}

// ---------------------------------------------------------------------------
// RFC 5545 pieces
// ---------------------------------------------------------------------------

/** Escapes a TEXT value (RFC 5545 3.3.11). */
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n")
    // Other control characters aren't allowed in TEXT.
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "");
}

const encoder = new TextEncoder();

/**
 * Folds one content line (RFC 5545 3.1): no line longer than 75 octets,
 * each continuation starting with a single space, and never a split inside
 * a multi-byte character. Returns the lines joined with CRLF.
 */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  // The first line holds 75 octets; the rest hold 74 after their space.
  let limit = 75;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (bytes + size > limit) {
      parts.push(current);
      current = "";
      bytes = 0;
      limit = 74;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

/** "20261211" for a DATE value. */
function icsDate(iso: ISODate): string {
  return iso.replace(/-/g, "");
}

/** "20261205T171500Z": a UTC DATE-TIME, for DTSTAMP. */
export function icsTimestamp(at: Date): string {
  return at.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/**
 * The alarm's TRIGGER, relative to the all-day event's start (midnight):
 * 9 AM the day before is "-PT15H", two days before "-P1DT15H".
 */
export function alarmTrigger(daysBefore: number, hour = ALARM_HOUR): string {
  const hours = daysBefore * 24 - hour;
  if (hours <= 0) return `PT${-hours}H`;
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return `-P${days > 0 ? `${days}D` : ""}${rest > 0 ? `T${rest}H` : ""}`;
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

/** The UID of a plan's installment: the same on every export. */
export function paymentUid(planId: string, index: number): string {
  return `plan-${planId}-${index}@${UID_DOMAIN}`;
}

/** The UID of one renewal of a subscription. */
export function renewalUid(subscriptionId: string, date: ISODate): string {
  return `sub-${subscriptionId}-${icsDate(date)}@${UID_DOMAIN}`;
}

/** The UID of a free trial's end (its own, so it's never taken for a renewal). */
export function trialEndUid(subscriptionId: string, date: ISODate): string {
  return `trial-${subscriptionId}-${icsDate(date)}@${UID_DOMAIN}`;
}

/** The UID of one loan payment, card payment or bill. */
export function dueUid(kind: "debt" | "bill", id: string, date: ISODate): string {
  return `${kind}-${id}-${icsDate(date)}@${UID_DOMAIN}`;
}

const DUE_LABEL = { loan: "Loan", card: "Card", bill: "Bill" } as const;

/** A trial's end gets its reminder 2 days before: time to cancel. */
export const TRIAL_ALARM_DAYS = 2;

/**
 * One event per unpaid installment ("Klarna · Nike $35.00"), per free
 * trial ending ("Trial ends · Disney+ $13.99", reminder 2 days before) and
 * per other subscription renewal in the next year ("Subscription · Netflix
 * $15.49"), per loan or card payment and per bill in the next year ("Loan ·
 * Honda Civic $196.00", "Bill · Electric $68.00"), by date, then UID.
 */
export function calendarEvents({
  items,
  subscriptions,
  debts = [],
  bills = [],
  today,
}: {
  items: { plan: Plan; payments: Payment[] }[];
  subscriptions: Subscription[];
  debts?: Debt[];
  bills?: Bill[];
  today: ISODate;
}): IcsEvent[] {
  const events: IcsEvent[] = [];
  for (const { plan, payments } of items) {
    const count = payments.length;
    payments.forEach((p, index) => {
      if (p.status === "paid") return;
      const which =
        count === 1 ? "Single payment" : `Payment ${index + 1} of ${count}`;
      events.push({
        uid: paymentUid(plan.id, index),
        date: p.dueDate,
        summary: `${providerLabel(plan.provider)} · ${plan.merchant} ${formatCents(p.amountCents)}`,
        description: `${which} for ${plan.merchant} with ${providerLabel(plan.provider)}, ${formatCents(p.amountCents)}.\n${EXPORT_AGAIN_NOTE}`,
        alarmDaysBefore: 1,
      });
    });
  }
  for (const r of upcomingRenewals(subscriptions, today, RENEWAL_DAYS)) {
    const sub = r.subscription;
    if (r.afterTrial) {
      // The day a free trial ends is its first charge: one event for both,
      // with the reminder 2 days ahead.
      events.push({
        uid: trialEndUid(sub.id, r.date),
        date: r.date,
        summary: `Trial ends · ${sub.name} ${formatCents(r.amountCents)}`,
        description: `The ${sub.name} free trial ends today, then ${formatPrice(r.amountCents, sub.cycle)} unless it's cancelled.\n${EXPORT_AGAIN_NOTE}`,
        alarmDaysBefore: TRIAL_ALARM_DAYS,
      });
      continue;
    }
    events.push({
      uid: renewalUid(sub.id, r.date),
      date: r.date,
      summary: `Subscription · ${sub.name} ${formatCents(r.amountCents)}`,
      description: `${sub.name} renews, ${formatCents(r.amountCents)}.\n${EXPORT_AGAIN_NOTE}`,
      alarmDaysBefore: 1,
    });
  }
  for (const d of dueItems(debts, bills, today, yearAhead(today))) {
    const amount = formatCents(d.amountCents);
    events.push({
      uid: dueUid(d.kind === "bill" ? "bill" : "debt", d.sourceId, d.date),
      date: d.date,
      summary: `${DUE_LABEL[d.kind]} · ${d.name} ${amount}`,
      description: `${
        d.kind === "bill" ? `${d.name} is due, ${amount}.` : `${d.name} payment, ${amount}, an estimate. ${ESTIMATE_NOTE}`
      }\n${EXPORT_AGAIN_NOTE}`,
      alarmDaysBefore: 1,
    });
  }
  return events.sort(
    (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.uid < b.uid ? -1 : 1),
  );
}

/** The whole file: a VCALENDAR of `events`, CRLF line endings, folded. */
export function serializeCalendar(events: IcsEvent[], now: Date): string {
  const stamp = icsTimestamp(now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${ICS_PRODID}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText("Stacked payments")}`,
  ];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(e.date)}`,
      `DTEND;VALUE=DATE:${icsDate(addDaysISO(e.date, 1))}`,
      ...(e.rrule ? [`RRULE:${e.rrule}`] : []),
      `SUMMARY:${escapeText(e.summary)}`,
      `DESCRIPTION:${escapeText(e.description)}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText(e.summary)}`,
      `TRIGGER:${alarmTrigger(e.alarmDaysBefore)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** Everything to export, as the file's text. */
export function buildCalendar(input: {
  items: { plan: Plan; payments: Payment[] }[];
  subscriptions: Subscription[];
  debts?: Debt[];
  bills?: Bill[];
  today: ISODate;
  now: Date;
  /** Add the monthly "Import your statement" reminder. */
  importReminder?: boolean;
}): string {
  const events = calendarEvents(input);
  if (input.importReminder) events.push(importReminderEvent(input.today));
  return serializeCalendar(events, input.now);
}
