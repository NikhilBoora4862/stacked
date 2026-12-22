import { addDaysISO, dayOfWeek } from "./dates";
import type { BackupData } from "./backup";
import { monthlyDate } from "./loans";
import { paymentsForPlan } from "./plan-payments";
import { generatePayments } from "./schedule";
import type {
  Bill,
  Debt,
  Payment,
  PaymentStatusOverride,
  PaySchedule,
  Plan,
  Subscription,
} from "./types";

/*
 * Sample data for demo mode. Pure and dated relative to `today`, so whatever
 * day it's loaded there is always an overdue payment, a stacked week on the
 * dashboard, and a payday within the next week. Payments are spread so that
 * only about every other week is a busy week (two or more unpaid payments).
 */

export function buildDemoData(today: string): BackupData {
  const day = (offset: number) => addDaysISO(today, offset);
  const plan = (id: string, fields: Omit<Plan, "id" | "createdAt">): Plan => ({
    id: `demo-${id}`,
    ...fields,
    createdAt: `${fields.startDate}T12:00:00.000Z`,
  });

  const plans: Plan[] = [
    // Payments: -20 (paid), -6 (unpaid: overdue), +8, +22.
    plan("sneakers", {
      provider: "afterpay",
      merchant: "Nike",
      purchaseCents: 14000,
      planType: "pay_in_4",
      startDate: day(-20),
      installmentCount: 4,
      firstPaymentAtPurchase: true,
    }),
    // Payments: -12 (paid), +2, +16, +30.
    plan("clothes", {
      provider: "klarna",
      merchant: "Zara",
      purchaseCents: 8999,
      planType: "pay_in_4",
      startDate: day(-12),
      installmentCount: 4,
      firstPaymentAtPurchase: true,
    }),
    // One payment at +8: the same day as an Afterpay payment, so that week stacks.
    plan("headphones", {
      provider: "zip",
      merchant: "Best Buy",
      purchaseCents: 22999,
      planType: "pay_in_30",
      startDate: day(-22),
      installmentCount: 1,
      firstPaymentAtPurchase: false,
    }),
    // Payments: -5 (paid), +9, +23, +37. The day after Nike's +8 and +22,
    // so the busy weeks are the ones that really stack (three payments
    // each) and the weeks between them, with only Zara due, are not.
    plan("home", {
      provider: "paypal",
      merchant: "Target",
      purchaseCents: 6400,
      planType: "pay_in_4",
      startDate: day(-5),
      installmentCount: 4,
      firstPaymentAtPurchase: true,
    }),
    // 12 monthly payments; the first (about a month after purchase) is paid.
    plan("laptop", {
      provider: "affirm",
      merchant: "Apple",
      purchaseCents: 129900,
      planType: "monthly",
      startDate: day(-40),
      installmentCount: 12,
      aprPercent: 15,
      firstPaymentAtPurchase: false,
    }),
  ];

  const paidIndexes: Record<string, number[]> = {
    "demo-sneakers": [0],
    "demo-clothes": [0],
    "demo-home": [0],
    "demo-laptop": [0],
  };
  const paymentStatuses: PaymentStatusOverride[] = plans.flatMap((p) => {
    const payments = generatePayments(p);
    return (paidIndexes[p.id] ?? []).map((index) => ({
      planId: p.id,
      index,
      status: "paid" as const,
      paidAt: payments[index].dueDate,
    }));
  });

  // Paid every other Friday; the next payday is 0–6 days away.
  const daysToFriday = (5 - dayOfWeek(today) + 7) % 7;

  return {
    plans,
    paymentStatuses,
    paySchedule: {
      frequency: "biweekly",
      nextPayDate: day(daysToFriday),
      netPayCents: 115000,
    },
    subscriptions: demoSubscriptions(today),
    ...demoLoansAndBills(today, day(daysToFriday)),
  };
}

/**
 * A mortgage on a small condo, a used car, a student loan, a credit card
 * and three bills: what a young adult on this pay might have. Each is due
 * once in the next two paychecks, placed so both checks cover them: the
 * condo and the car insurance from the second, everything else from the
 * first.
 */
export function demoLoansAndBills(today: string, payday: string): { debts: Debt[]; bills: Bill[] } {
  const createdAt = `${addDaysISO(today, -60)}T12:00:00.000Z`;
  const due = (offset: number) => addDaysISO(payday, offset);
  const dayOf = (iso: string) => Number(iso.slice(8));
  /** The start that puts a loan `made` payments in, the next on `next`. */
  const loan = (next: string, made: number) => ({
    startDate: monthlyDate(next, -(made + 1), 15),
    paymentDay: dayOf(next),
    monthlyExtras: [],
    lumpSums: [],
    createdAt,
  });
  const bill = (id: string, fields: Omit<Bill, "id" | "createdAt" | "frequency">): Bill => ({
    id: `demo-bill-${id}`,
    frequency: "monthly",
    ...fields,
    createdAt,
  });
  const card = due(6);
  return {
    debts: [
      {
        id: "demo-mortgage",
        type: "mortgage",
        name: "First condo",
        lender: "Rocket Mortgage",
        amountCents: 8_800_000,
        aprPercent: 6.25,
        termMonths: 360,
        escrowCents: 13500,
        pmiCents: 3800,
        ...loan(due(17), 26),
      },
      {
        id: "demo-car",
        type: "auto",
        name: "Honda Civic",
        lender: "Ally Auto",
        amountCents: 980_000,
        aprPercent: 7.4,
        termMonths: 60,
        ...loan(due(2), 17),
      },
      {
        id: "demo-student",
        type: "student",
        name: "Student loans",
        lender: "Nelnet",
        amountCents: 1_400_000,
        aprPercent: 5.5,
        termMonths: 120,
        ...loan(due(9), 31),
      },
      {
        id: "demo-card",
        type: "card",
        name: "Everyday card",
        lender: "Chase",
        amountCents: 142_000,
        aprPercent: 23.9,
        payment: { kind: "fixed", cents: 6000 },
        // Entered five payments ago.
        startDate: addDaysISO(monthlyDate(card, -6, dayOf(card)), 1),
        paymentDay: dayOf(card),
        monthlyExtras: [],
        lumpSums: [],
        createdAt,
      },
    ],
    bills: [
      bill("electric", { name: "Electric", amountCents: 6800, dueDate: due(4), category: "utilities" }),
      bill("phone", { name: "Phone", amountCents: 5500, dueDate: due(11), category: "phone" }),
      bill("insurance", { name: "Car insurance", amountCents: 11200, dueDate: due(20), category: "insurance" }),
    ],
  };
}

/**
 * Six subscriptions, so the bell always has something to say: Netflix renews
 * tomorrow, a Disney+ trial ends in 3 days, and Spotify went up 9 days ago.
 * One yearly, one paused.
 */
export function demoSubscriptions(today: string): Subscription[] {
  const day = (offset: number) => addDaysISO(today, offset);
  const sub = (
    id: string,
    fields: Omit<Subscription, "id" | "createdAt" | "priceHistory" | "isTrial"> & {
      priceHistory?: Subscription["priceHistory"];
      isTrial?: boolean;
      addedDaysAgo: number;
    },
  ): Subscription => {
    const { addedDaysAgo, priceHistory, isTrial = false, ...rest } = fields;
    return {
      id: `demo-sub-${id}`,
      ...rest,
      isTrial,
      priceHistory: priceHistory ?? [
        { date: day(-addedDaysAgo), priceCents: rest.priceCents },
      ],
      createdAt: `${day(-addedDaysAgo)}T12:00:00.000Z`,
    };
  };
  return [
    sub("netflix", {
      name: "Netflix",
      priceCents: 1549,
      cycle: "monthly",
      nextRenewal: day(1),
      status: "active",
      category: "streaming",
      addedDaysAgo: 300,
    }),
    sub("spotify", {
      name: "Spotify Premium",
      priceCents: 1199,
      cycle: "monthly",
      nextRenewal: day(12),
      status: "active",
      category: "music",
      addedDaysAgo: 420,
      priceHistory: [
        { date: day(-420), priceCents: 1099 },
        { date: day(-9), priceCents: 1199 },
      ],
    }),
    sub("disney", {
      name: "Disney+",
      priceCents: 1399,
      cycle: "monthly",
      // A free trial ending in 2 days: its badge, the top of the list, the
      // bell and Renewing soon.
      nextRenewal: day(2),
      status: "active",
      isTrial: true,
      trialEndsOn: day(2),
      priceAfterTrial: 1399,
      category: "streaming",
      notes: "Signed up for one show. Cancel before the trial ends if done.",
      addedDaysAgo: 4,
    }),
    sub("icloud", {
      name: "iCloud+",
      priceCents: 299,
      cycle: "monthly",
      nextRenewal: day(18),
      status: "active",
      category: "cloud",
      addedDaysAgo: 200,
    }),
    sub("prime", {
      name: "Amazon Prime",
      priceCents: 13900,
      cycle: "yearly",
      nextRenewal: day(75),
      status: "active",
      category: "shopping",
      addedDaysAgo: 290,
    }),
    sub("peloton", {
      name: "Peloton App",
      priceCents: 1299,
      cycle: "monthly",
      nextRenewal: day(20),
      status: "paused",
      category: "fitness",
      addedDaysAgo: 150,
    }),
  ];
}

/**
 * The sample plans with their payments (statuses merged in), as the app's
 * hooks would return them. Used for the landing-page preview and in tests.
 */
export function demoItems(today: string): {
  items: { plan: Plan; payments: Payment[] }[];
  paySchedule: PaySchedule;
} {
  const data = buildDemoData(today);
  if (!data.paySchedule) throw new Error("Demo data has no pay schedule");
  return {
    items: data.plans.map((plan) => ({
      plan,
      payments: paymentsForPlan(plan, data.paymentStatuses, data.extraPayments),
    })),
    paySchedule: data.paySchedule,
  };
}
