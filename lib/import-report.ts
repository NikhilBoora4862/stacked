import type { DebtFormValues } from "./debt-form";
import { formatDueDate } from "./format";
import { loanPrefill, type LoanPayments } from "./lenders";
import type { PlanFormValues } from "./plan-form";
import type { SubscriptionFormValues } from "./subscription-form";
import type { ISODate } from "./types";
import {
  planPrefill,
  subscriptionPrefill,
  trialPrefill,
  type BnplItem,
  type Finding,
  type LookItem,
  type PriceHike,
  type RecurringCharge,
  type TrialConversion,
  type WatchdogReport,
} from "./watchdog";

/*
 * What the report page offers on each finding, worked out here so the page
 * only lays it out. Every finding can be marked normal; this is the other
 * action, when there is one.
 */

export type AnyFinding =
  | Finding<RecurringCharge>
  | Finding<PriceHike>
  | Finding<TrialConversion>
  | Finding<LookItem>
  | Finding<BnplItem>
  | Finding<LoanPayments>;

export type FindingAction =
  | { kind: "add-subscription"; values: SubscriptionFormValues }
  | { kind: "add-plan"; values: PlanFormValues }
  | { kind: "add-loan"; values: DebtFormValues }
  | { kind: "add-card"; values: DebtFormValues }
  | { kind: "mark-paid"; planId: string; index: number };

export const ACTION_LABELS: Record<FindingAction["kind"], string> = {
  "add-subscription": "Add to Subscriptions",
  "add-plan": "Add this plan",
  "add-loan": "Add this loan",
  "add-card": "Add this card",
  "mark-paid": "Mark paid",
};

export function findingAction(f: AnyFinding, report: Pick<WatchdogReport, "recurring">, today: ISODate): FindingAction | null {
  switch (f.section) {
    case "untracked": {
      const r = f.data as RecurringCharge;
      return { kind: "add-subscription", values: subscriptionPrefill(r, today) };
    }
    case "hikes": {
      const h = f.data as PriceHike;
      if (h.tracked) return null;
      // Not in Subscriptions yet: add it at the new price.
      const r = report.recurring.find((x) => x.merchantKey === h.merchantKey && x.cadence === h.cadence);
      return r ? { kind: "add-subscription", values: subscriptionPrefill(r, today) } : null;
    }
    case "trials": {
      const t = f.data as TrialConversion;
      return t.tracked ? null : { kind: "add-subscription", values: trialPrefill(t, today) };
    }
    case "look":
      return null;
    case "bnpl": {
      const b = f.data as BnplItem;
      return b.kind === "matched"
        ? { kind: "mark-paid", planId: b.planId, index: b.index }
        : { kind: "add-plan", values: planPrefill(b, today) };
    }
    case "loans": {
      const p = f.data as LoanPayments;
      return { kind: p.type === "card" ? "add-card" : "add-loan", values: loanPrefill(p, today) };
    }
  }
}

/** "Your statements cover Jul 16 to Dec 14." */
export function coverageText(report: Pick<WatchdogReport, "from" | "to">, today: ISODate): string | null {
  if (!report.from || !report.to) return null;
  if (report.from === report.to) return `Your statements cover ${formatDueDate(report.from, today)}.`;
  return `Your statements cover ${formatDueDate(report.from, today)} to ${formatDueDate(report.to, today)}.`;
}

/** "2 findings marked normal aren't shown." */
export function dismissedText(count: number): string | null {
  if (count === 0) return null;
  return `${count} ${count === 1 ? "finding" : "findings"} you marked normal ${count === 1 ? "isn't" : "aren't"} shown.`;
}
