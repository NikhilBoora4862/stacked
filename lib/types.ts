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
