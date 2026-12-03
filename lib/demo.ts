import { addDaysISO, dayOfWeek } from "./dates";
import type { BackupData } from "./backup";
import { paymentsForPlan } from "./plan-payments";
import { generatePayments } from "./schedule";
import type { Payment, PaymentStatusOverride, PaySchedule, Plan } from "./types";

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
  };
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
