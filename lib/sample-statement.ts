import { toCsv } from "./csv";
import { addDaysISO } from "./dates";
import type { WatchdogPlan } from "./watchdog";
import type { ISODate, Provider } from "./types";

/*
 * "Try with a sample statement": a made-up card statement in Chase's CSV
 * layout, dated relative to `today`, with something for every part of the
 * report. Every row is invented; none comes from a real statement.
 *
 * - Netflix, monthly, $15.49 three times then $17.99: not tracked, and a
 *   price rise.
 * - Spotify, monthly, $11.99 six times: not tracked.
 * - Headspace, $0.99 then $12.99 a week later, then monthly: a trial that
 *   turned into a charge.
 * - DoorDash, the same $23.40 twice a day apart: a duplicate.
 * - Trader Joe's: groceries around $55, then $168.40: more than twice usual.
 * - Bluewave Studio, $1.49 once: a small charge from somewhere new.
 * - A $29.00 late fee.
 * - Klarna for Zara, $24.75 every two weeks: no plan has it.
 * - Upstart, $118.40 a month: a loan payment.
 * - When one of your plans has a payment due in the last 6 weeks that isn't
 *   marked paid, a charge for that payment: one to mark paid.
 * - Coffee, a card payment and a refund, which aren't checked but are counted.
 */

export const SAMPLE_STATEMENT_NAME = "sample-statement.csv";

const HEADER = ["Transaction Date", "Post Date", "Description", "Category", "Type", "Amount", "Memo"];

/** How each provider's installments read on a card statement. */
const DESCRIPTOR: Record<Exclude<Provider, "other">, (store: string) => string> = {
  afterpay: (s) => `AFTERPAY* ${s}`,
  klarna: (s) => `KLARNA* ${s}`,
  affirm: (s) => `AFFIRM * ${s}`,
  paypal: () => "PAYPAL *PAYIN4",
  sezzle: (s) => `SEZZLE* ${s}`,
  zip: (s) => `ZIP.CO* ${s}`,
};

/** "12/09/2026" */
function us(date: ISODate): string {
  return `${date.slice(5, 7)}/${date.slice(8, 10)}/${date.slice(0, 4)}`;
}

/** Cents to Chase's signed amount: charges negative. */
function amount(cents: number): string {
  const sign = cents > 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** The plan payment the sample pays, if any: unpaid, due in the last 6 weeks. */
export function samplePlanPayment(plans: WatchdogPlan[], today: ISODate) {
  const from = addDaysISO(today, -42);
  for (const { plan, payments } of plans) {
    if (plan.provider === "other") continue;
    const index = payments.findIndex((p) => p.status !== "paid" && p.dueDate >= from && p.dueDate <= today);
    if (index !== -1) return { plan, payment: payments[index], index };
  }
  return null;
}

export function sampleStatementCsv(today: ISODate, plans: WatchdogPlan[] = []): string {
  const day = (offset: number) => addDaysISO(today, offset);
  const rows: { date: ISODate; description: string; category: string; type: string; cents: number }[] = [];
  const charge = (date: ISODate, description: string, cents: number, category = "Shopping") =>
    rows.push({ date, description, category, type: "Sale", cents });

  // Monthly, on roughly the same day: -150, -120, -90, -60, -30, -0.
  const months = [-152, -122, -91, -61, -30, -1];
  months.forEach((o, i) => charge(day(o), "NETFLIX.COM", i < 3 ? 1549 : 1799, "Entertainment"));
  months.forEach((o) => charge(day(o - 3), "SPOTIFY USA", 1199, "Entertainment"));

  charge(day(-75), "HEADSPACE.COM", 99, "Health & Wellness");
  charge(day(-68), "HEADSPACE.COM", 1299, "Health & Wellness");
  charge(day(-38), "HEADSPACE.COM", 1299, "Health & Wellness");
  charge(day(-8), "HEADSPACE.COM", 1299, "Health & Wellness");

  charge(day(-12), "DOORDASH*CHIPOTLE", 2340, "Food & Drink");
  charge(day(-11), "DOORDASH*CHIPOTLE", 2340, "Food & Drink");

  [
    [-140, 5210],
    [-109, 4780],
    [-83, 6125],
    [-47, 5500],
    [-26, 5835],
    [-4, 16840],
  ].forEach(([o, c]) => charge(day(o), "TRADER JOE S #552 OAKLAND CA", c, "Groceries"));

  charge(day(-17), "BLUEWAVE STUDIO", 149);
  rows.push({ date: day(-20), description: "LATE FEE", category: "Fees & Adjustments", type: "Fee", cents: 2900 });

  for (const o of [-30, -16, -2]) charge(day(o), "KLARNA* ZARA", 2475);

  for (const o of [-139, -109, -78, -48, -17]) charge(day(o), "UPSTART NETWORK PAYMENT", 11840, "Bills & Utilities");

  const due = samplePlanPayment(plans, today);
  if (due) {
    const provider = due.plan.provider as Exclude<Provider, "other">;
    const store = due.plan.merchant.toUpperCase().replace(/[^A-Z0-9 ]/g, "");
    charge(due.payment.dueDate, DESCRIPTOR[provider](store), due.payment.amountCents);
  }

  // Not checked, but counted: coffee here and there, a card payment, a refund.
  [
    [-133, 675],
    [-97, 540],
    [-64, 815],
    [-33, 460],
    [-14, 925],
    [-6, 610],
  ].forEach(([o, c]) => charge(day(o), "SQ *BLUE BOTTLE COFFEE", c, "Food & Drink"));
  rows.push({ date: day(-45), description: "AUTOMATIC PAYMENT - THANK", category: "", type: "Payment", cents: -25000 });
  rows.push({ date: day(-15), description: "AMAZON.COM*RETURN", category: "Shopping", type: "Return", cents: -1999 });

  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return toCsv([
    HEADER,
    ...rows.map((r) => [us(r.date), us(addDaysISO(r.date, 1)), r.description, r.category, r.type, amount(r.cents), ""]),
  ]);
}
