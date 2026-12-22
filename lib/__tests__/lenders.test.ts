import { describe, expect, it } from "vitest";
import { findingAction } from "@/lib/import-report";
import { findLoanPayments, lenderPayment, loanPrefill } from "@/lib/lenders";
import { classifyRow, type StatementTransaction } from "@/lib/statement";
import type { Debt } from "@/lib/types";
import { buildReport, findingCount, reportSummary } from "@/lib/watchdog";
import { normalizeMerchant } from "@/lib/merchants";

const TODAY = "2026-12-22";
let n = 0;
const row = (description: string, amountCents: number, date = "2026-12-01"): StatementTransaction => {
  const m = normalizeMerchant(description);
  return { id: `t${n++}`, date, description, amountCents, kind: classifyRow(description, amountCents), merchant: m.name, merchantKey: m.key, account: "Checking" } as StatementTransaction;
};
const report = (transactions: StatementTransaction[], debts: Debt[] = [], dismissed: string[] = []) =>
  buildReport({ transactions, subscriptions: [], plans: [], debts, dismissed, today: TODAY });

describe("lenders by name", () => {
  it.each([
    ["ROCKET MORTGAGE LOAN PMT", "Rocket Mortgage", "mortgage"],
    ["MR. COOPER MTG PYMT", "Mr. Cooper", "mortgage"],
    ["MR COOPER ONLINE PAYMENT", "Mr. Cooper", "mortgage"],
    ["NAVIENT NAVI DEBIT", "Navient", "student"],
    ["DEPT EDUCATION NELNET STUDENT LN", "Nelnet", "student"],
    ["MOHELA STUDENT LOAN", "MOHELA", "student"],
    ["AIDVANTAGE PAYMENT", "Aidvantage", "student"],
    ["ALLY AUTO PAYMENT", "Ally Auto", "auto"],
    ["TOYOTA FINANCIAL SERVICES RETAIL PAY", "Toyota Financial", "auto"],
    ["CAPITAL ONE AUTO CARPAY", "Capital One Auto", "auto"],
    ["SOFI LENDING LOAN PMT", "SoFi", "personal"],
    ["UPSTART NETWORK INC", "Upstart", "personal"],
    ["LENDINGCLUB CORP PAYMENT", "LendingClub", "personal"],
    ["CHASE CREDIT CRD AUTOPAY", "Chase", "card"],
    ["CAPITAL ONE CRCARDPMT", "Capital One", "card"],
    ["AMERICAN EXPRESS ACH PMT", "American Express", "card"],
    ["DISCOVER E-PAYMENT", "Discover", "card"],
    ["CITI AUTOPAY PAYMENT", "Citi", "card"],
  ])("%s is %s", (d, name, type) => {
    expect(lenderPayment(row(d, 12345))).toEqual({ name, type });
  });

  it.each([
    "SOFI BANK TRANSFER",
    "SOFI MONEY",
    "ALLY BANK TRANSFER",
    "NETFLIX.COM",
    "DISCOVER ZOO TICKETS",
    "TOYOTA OF BERKELEY SERVICE",
    "CAPITAL ONE CAFE",
    "KLARNA* NIKE",
    "ROCKET FIZZ SODA",
    "LATE FEE CHASE CARD PAYMENT",
  ])("%s isn't a loan payment", (d) => {
    expect(lenderPayment(row(d, 5000))).toBeNull();
  });

  it("a payment received on the card's own statement isn't one", () => {
    expect(lenderPayment(row("CHASE CREDIT CRD AUTOPAY", -25000))).toBeNull();
  });
});

describe("on the report", () => {
  const car = ["2026-10-05", "2026-11-05", "2026-12-07"].map((d) => row("TOYOTA FINANCIAL PAYMENT", 24618, d));

  it("offers Add this loan with the amount and day filled in", () => {
    const r = report(car);
    expect(r.loans).toHaveLength(1);
    // Never also a subscription.
    expect(r.untracked).toEqual([]);
    expect(findingCount(r)).toBe(1);
    expect(reportSummary(r)).toContain("1 loan or card isn't on your Loans page.");
    expect(r.loans[0]).toMatchObject({ title: "Toyota Financial", detail: "$246.18" });
    expect(r.loans[0].sentence).toBe("Paid 3 times since Oct 5, most recently $246.18 on Dec 7. It isn't on your Loans page.");
    expect(findingAction(r.loans[0], r, TODAY)).toMatchObject({
      kind: "add-loan",
      values: { type: "auto", name: "Toyota Financial", lender: "Toyota Financial", paymentDay: "5", statementPaymentCents: 24618, startDate: "", amount: "" },
    });
  });

  it("offers a card with its payment", () => {
    const r = report([row("CHASE CREDIT CRD AUTOPAY", 25000, "2026-12-12")]);
    expect(findingAction(r.loans[0], r, TODAY)).toMatchObject({
      kind: "add-card",
      values: { type: "card", name: "Chase card", paymentKind: "fixed", payment: "250.00", paymentDay: "12", amount: "" },
    });
  });

  it("goes once the loan is added, or marked normal; a card doesn't stand in for a loan", () => {
    const debt = { id: "d", type: "auto", name: "Corolla", lender: "Toyota Financial", amountCents: 12_000_00, aprPercent: 5, termMonths: 60, startDate: "2025-01-01", paymentDay: 5, monthlyExtras: [], lumpSums: [], createdAt: "" } as Debt;
    expect(report(car, [debt]).loans).toEqual([]);
    expect(report(car, [{ ...debt, lender: undefined, name: "Toyota Financial" } as Debt]).loans).toEqual([]);
    expect(report(car, [{ ...debt, type: "card", payment: { kind: "minimum" } } as unknown as Debt]).loans).toHaveLength(1);
    const r = report(car);
    expect(report(car, [], [r.loans[0].id])).toMatchObject({ loans: [], dismissedCount: 1 });
  });

  it("tells two loans with one lender apart", () => {
    const two = ["2026-11-20", "2026-12-20"].flatMap((d) => [row("NELNET STUDENT LN", 15200, d), row("NELNET STUDENT LN", 8800, d)]);
    expect(findLoanPayments(two).map((p) => p.latestCents).sort()).toEqual([15200, 8800]);
    // One loan with an extra payment in another month stays one.
    expect(findLoanPayments([...car, row("TOYOTA FINANCIAL PAYMENT", 30000, "2026-09-05")])).toHaveLength(1);
  });

  it("prefills nothing it can't know", () => {
    const [p] = findLoanPayments(car);
    expect(loanPrefill(p, TODAY)).toMatchObject({ apr: "", amount: "", startDate: "" });
  });
});
