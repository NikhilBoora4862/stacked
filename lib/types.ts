export type Provider =
  | "afterpay"
  | "klarna"
  | "affirm"
  | "paypal"
  | "sezzle"
  | "zip"
  | "other";

export type PlanType = "pay_in_4" | "pay_in_30" | "monthly";

/** A calendar date in YYYY-MM-DD form. Never a timestamp. */
export type ISODate = string;

export interface Plan {
  id: string;
  provider: Provider;
  merchant: string;
  /** Total purchase price, integer cents. */
  purchaseCents: number;
  planType: PlanType;
  /** Date of purchase / first payment. */
  startDate: ISODate;
  /** 4 for pay_in_4, 1 for pay_in_30, 3–48 for monthly. */
  installmentCount: number;
  /** Monthly plans only; 0 allowed. */
  aprPercent?: number;
  /** True for most pay_in_4 plans. */
  firstPaymentAtPurchase: boolean;
  notes?: string;
  createdAt: string;
}

export type PaymentStatus = "upcoming" | "paid" | "missed";

export interface Payment {
  id: string;
  planId: string;
  dueDate: ISODate;
  /** Integer cents. */
  amountCents: number;
  status: PaymentStatus;
  paidAt?: string;
  /**
   * The scheduled amount, when extra payments took some of it off
   * (amountCents is then what's left of it). Absent otherwise.
   */
  scheduledCents?: number;
  /** Extra payments covered all of it: status is "paid", amountCents 0. */
  coveredByExtra?: boolean;
}

export type PayFrequency = "weekly" | "biweekly" | "semimonthly" | "monthly";

export interface PaySchedule {
  frequency: PayFrequency;
  nextPayDate: ISODate;
  /** Take-home pay per paycheck, integer cents. */
  netPayCents: number;
}

/**
 * A stored paid/missed status for one installment. Payments themselves are
 * never stored: they're regenerated from the Plan and these are merged in by
 * index. No record means the payment is "upcoming".
 */
export interface PaymentStatusOverride {
  planId: string;
  /** Installment index, matching generatePayments() order. */
  index: number;
  status: "paid" | "missed";
  /** YYYY-MM-DD, set when marked paid. */
  paidAt?: ISODate;
}

/** One part of an extra payment: how much came off which installment. */
export interface ExtraAllocation {
  /** Installment index, matching generatePayments() order. */
  index: number;
  cents: number;
}

/**
 * Money paid toward a plan on top of its schedule (or to pay it off). The
 * schedule itself is never rewritten: payments are derived from the plan,
 * then statuses, then these. `allocations` records how the amount was split
 * when it was applied (last unpaid payment first), so later status changes
 * can't move it.
 */
export interface ExtraPayment {
  id: string;
  planId: string;
  kind: "extra";
  /** Integer cents, more than 0. */
  amountCents: number;
  /** The day it was paid. */
  date: ISODate;
  allocations: ExtraAllocation[];
  /** ISO timestamp, for ordering. */
  createdAt: string;
}

export type BillingCycle = "weekly" | "monthly" | "quarterly" | "yearly";

export type SubscriptionStatus = "active" | "paused" | "cancelled";

/**
 * A status as stored. "trial" is only in data saved before the Free trial
 * switch (`isTrial`): reading it gives an active subscription with
 * `isTrial` set (normalizeSubscription in lib/subscriptions.ts).
 */
export type StoredSubscriptionStatus = SubscriptionStatus | "trial";

export type SubscriptionCategory =
  | "streaming"
  | "music"
  | "software"
  | "cloud"
  | "news"
  | "fitness"
  | "gaming"
  | "food"
  | "shopping"
  | "other";

/** A price and the day it started. */
export interface PricePoint {
  date: ISODate;
  /** Integer cents per billing cycle. */
  priceCents: number;
}

/**
 * A recurring charge the user tracks by hand (lib/subscriptions.ts). Only
 * one renewal date is stored; later ones are counted from it.
 */
export interface Subscription {
  id: string;
  name: string;
  /** The current price per cycle, integer cents (the history's last price). */
  priceCents: number;
  cycle: BillingCycle;
  /** The next charge. For a trial, the first charge: `trialEndsOn`. */
  nextRenewal: ISODate;
  status: SubscriptionStatus;
  /**
   * A free trial, until the end date passes and the user answers "Did you
   * cancel?" (Kept it makes it a regular subscription, Cancelled marks it
   * cancelled). Missing in older data: false.
   */
  isTrial: boolean;
  /** Trials only: the day it turns into a paid subscription (the first charge). */
  trialEndsOn?: ISODate;
  /**
   * Trials only: what it charges each cycle once the trial ends, integer
   * cents. Always the same as `priceCents` (the form, a logged price change
   * and an imported file keep them together).
   */
  priceAfterTrial?: number;
  category: SubscriptionCategory;
  notes?: string;
  /** Every price it has had, oldest first. At least one entry. */
  priceHistory: PricePoint[];
  /** ISO timestamp. */
  createdAt: string;
}

/**
 * A subscription as IndexedDB or a backup file may hold it, saved by this
 * version or an older one: maybe no `isTrial`, maybe status "trial" with
 * `trialEnd`. Read through normalizeSubscription before use.
 */
export type StoredSubscription = Omit<Subscription, "status" | "isTrial"> & {
  status: StoredSubscriptionStatus;
  isTrial?: boolean;
  /** Before the Free trial switch: a status "trial" subscription's end. */
  trialEnd?: ISODate;
};

/** A row read from a bank or card statement (lib/statement.ts). */
export interface ImportedTransaction {
  /** A hash of the date, amount, description and account (and which copy of the row it is). */
  id: string;
  date: ISODate;
  description: string;
  /** Integer cents. Positive is money out, negative money in. */
  amountCents: number;
  kind: "charge" | "payment" | "transfer" | "refund" | "pending";
  merchant: string;
  merchantKey: string;
  account: string;
}

/** An imported row as stored, with when it was imported. */
export interface StoredTransaction extends ImportedTransaction {
  /** ISO timestamp of the import that first added it. */
  importedAt: string;
}

/** A statement finding the user marked "This is normal". */
export interface WatchdogDismissal {
  /** The finding's id (lib/watchdog.ts). */
  id: string;
  /** ISO timestamp. */
  dismissedAt: string;
}

export type LoanType = "mortgage" | "auto" | "personal" | "student";
export type DebtType = LoanType | "card";

interface DebtBase {
  id: string;
  /** "Honda Civic", "Everyday card". */
  name: string;
  /** Who it's owed to, as text. Never a logo. */
  lender?: string;
  aprPercent: number;
  /** Day of the month payments are due, 1–31 (the last day of shorter months). */
  paymentDay: number;
  /**
   * What's paid each month on top of the payment, as a list of changes: the
   * latest one on or before a payment's date counts (lib/loans.ts).
   */
  monthlyExtras: { from: ISODate; cents: number }[];
  /** One-time extra payments. */
  lumpSums: { date: ISODate; cents: number }[];
  /** ISO timestamp. */
  createdAt: string;
}

/** A fixed-rate loan. Its payments are worked out, never stored. */
export interface LoanDebt extends DebtBase {
  type: LoanType;
  /** The original amount borrowed. */
  amountCents: number;
  termMonths: number;
  /** The day the loan started; the first payment is the month after. */
  startDate: ISODate;
  /** Mortgages: property taxes and insurance collected with each payment. */
  escrowCents?: number;
  /** Mortgages: mortgage insurance collected with each payment. */
  pmiCents?: number;
}

export interface CardDebt extends DebtBase {
  type: "card";
  /** The balance on `startDate`. */
  amountCents: number;
  /** The day the balance was entered or last changed. */
  startDate: ISODate;
  payment: { kind: "fixed"; cents: number } | { kind: "minimum" };
}

export type Debt = LoanDebt | CardDebt;

export type BillCategory =
  | "housing"
  | "utilities"
  | "phone"
  | "insurance"
  | "transport"
  | "health"
  | "education"
  | "other";

/** Something paid on a schedule that isn't a loan: rent, power, insurance. */
export interface Bill {
  id: string;
  name: string;
  amountCents: number;
  frequency: BillingCycle;
  /** One day it's due; every other due date is counted from it. */
  dueDate: ISODate;
  category: BillCategory;
  /** ISO timestamp. */
  createdAt: string;
}
