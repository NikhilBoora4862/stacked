import { describe, expect, it } from "vitest";
import { billToFormValues, defaultBillValues, validateBillForm } from "@/lib/bill-form";
import {
  amountForPayment,
  debtFields,
  debtPreview,
  debtToFormValues,
  defaultDebtValues,
  validateDebtForm,
  withDebtType,
  withStatementAmount,
  type DebtFormValues,
} from "@/lib/debt-form";
import { simulateExtra, shortMonth } from "@/lib/extra-simulator";
import { loanPayment } from "@/lib/loans";
import type { Bill, CardDebt, Debt, LoanDebt } from "@/lib/types";

const TODAY = "2026-12-22";
const meta = { id: "x", createdAt: "2026-12-22T12:00:00.000Z" };
const values = (patch: Partial<DebtFormValues> = {}): DebtFormValues => ({
  ...defaultDebtValues(TODAY),
  name: "Honda Civic",
  amount: "25,000",
  apr: "6",
  startDate: "2025-01-10",
  paymentDay: "5",
  ...patch,
});
const build = (v: DebtFormValues, existing?: Debt): Debt => {
  const r = validateDebtForm(v, meta, TODAY, existing);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.debt;
};
const errorsOf = (v: DebtFormValues) => {
  const r = validateDebtForm(v, meta, TODAY);
  return r.ok ? {} : r.errors;
};

describe("the debt form", () => {
  it("shows only the fields a type needs", () => {
    const of = (type: DebtFormValues["type"], paymentKind: "fixed" | "minimum" = "fixed") => debtFields({ type, paymentKind });
    expect(of("mortgage")).toEqual(["name", "lender", "amount", "apr", "term", "startDate", "paymentDay", "escrow", "pmi"]);
    for (const t of ["auto", "student", "personal"] as const) {
      expect(of(t)).toEqual(["name", "lender", "amount", "apr", "term", "startDate", "paymentDay"]);
    }
    expect(of("card")).toEqual(["name", "lender", "amount", "apr", "paymentKind", "payment", "paymentDay"]);
    expect(of("card", "minimum")).not.toContain("payment");
  });

  it("brings each type's usual term, unless one was typed", () => {
    expect(withDebtType(defaultDebtValues(TODAY, "auto"), "mortgage").term).toBe("360");
    expect(withDebtType({ ...defaultDebtValues(TODAY, "auto"), term: "72" }, "student").term).toBe("72");
    expect(withDebtType(defaultDebtValues(TODAY, "card"), "personal").term).toBe("36");
  });

  it("builds a loan", () => {
    expect(build(values())).toEqual({
      ...meta,
      type: "auto",
      name: "Honda Civic",
      amountCents: 25_000_00,
      aprPercent: 6,
      termMonths: 60,
      startDate: "2025-01-10",
      paymentDay: 5,
      monthlyExtras: [],
      lumpSums: [],
    });
  });

  it("keeps escrow and PMI to mortgages", () => {
    const m = build(values({ type: "mortgage", term: "360", escrow: "310", pmi: "" })) as LoanDebt;
    expect(m.escrowCents).toBe(310_00);
    expect(m).not.toHaveProperty("pmiCents");
    expect(build(values({ escrow: "310" }))).not.toHaveProperty("escrowCents");
  });

  it("says what's wrong, field by field, and only for fields that show", () => {
    expect(errorsOf(values({ name: " ", amount: "x", apr: "", term: "0", paymentDay: "32", startDate: "" }))).toEqual({
      name: expect.any(String),
      amount: expect.any(String),
      apr: expect.any(String),
      term: expect.any(String),
      paymentDay: expect.any(String),
      startDate: expect.any(String),
    });
    expect(errorsOf(values({ type: "card", term: "", startDate: "", payment: "" }))).toEqual({ payment: expect.any(String) });
    expect(errorsOf(values({ type: "card", term: "", paymentKind: "minimum" }))).toEqual({});
    expect(errorsOf(values({ type: "mortgage", escrow: "abc" }))).toEqual({ escrow: expect.any(String) });
    expect(errorsOf(values({ apr: "101" }))).toHaveProperty("apr");
    expect(errorsOf(values({ apr: "6.875%" }))).toEqual({});
  });

  it("round-trips through the edit form, extras kept", () => {
    const debt = { ...build(values()), monthlyExtras: [{ from: "2026-01-01", cents: 50_00 }] };
    expect(build(debtToFormValues(debt, TODAY), debt)).toEqual(debt);
  });

  it("a card's unchanged balance keeps its date; a new one counts from today", () => {
    const card = {
      ...build(values({ type: "card", amount: "1000", apr: "24", payment: "90" })),
      startDate: "2026-06-01",
    } as CardDebt;
    const form = debtToFormValues(card, TODAY);
    expect(form.amount).not.toBe("1000.00");
    expect(build({ ...form, name: "Renamed" }, card)).toEqual({ ...card, name: "Renamed" });
    expect(build({ ...form, amount: "700" }, card)).toMatchObject({ amountCents: 700_00, startDate: TODAY });
  });

  it("previews the payment and the payoff", () => {
    expect(debtPreview(build(values()))).toBe("$483.32 a month, paid off January 2030.");
    expect(debtPreview(build(values({ type: "card", amount: "5000", apr: "24", payment: "90" })))).toBe(
      "$90.00 a month. This payment never pays it off.",
    );
  });

  it("works a loan's amount back from a statement's payment", () => {
    for (const [p, apr, n] of [[25_000_00, 6, 60], [300_000_00, 6.5, 360], [12_000_00, 0, 24]]) {
      expect(Math.abs(amountForPayment(loanPayment(p, apr, n), apr, n) - p)).toBeLessThan(100);
    }
    const v = values({ amount: "", statementPaymentCents: 483_32 });
    expect(withStatementAmount(v, false).amount).toBe("25000.00");
    expect(withStatementAmount({ ...v, apr: "" }, false).amount).toBe("");
    expect(withStatementAmount({ ...v, amount: "9" }, true).amount).toBe("9");
    // Escrow isn't part of the loan.
    const m = withStatementAmount({ ...v, type: "mortgage", term: "360", apr: "6.5", statementPaymentCents: 2_206_20, escrow: "310" }, false);
    expect(Math.abs(Number(m.amount) - 300_000)).toBeLessThan(2);
  });
});

describe("the bill form", () => {
  it("builds a bill, and says what's missing", () => {
    const r = validateBillForm({ ...defaultBillValues(TODAY), name: "Electric", amount: "84.20" }, meta, TODAY);
    expect(r).toEqual({
      ok: true,
      bill: { ...meta, name: "Electric", amountCents: 84_20, frequency: "monthly", dueDate: TODAY, category: "utilities" },
    });
    const bad = validateBillForm({ ...defaultBillValues(TODAY), dueDate: "" }, meta, TODAY);
    expect(!bad.ok && Object.keys(bad.errors).sort()).toEqual(["amount", "dueDate", "name"]);
  });

  it("a bill on the 31st stays on the 31st when it's edited in a short month", () => {
    const bill: Bill = { ...meta, name: "Rent", amountCents: 900_00, frequency: "monthly", dueDate: "2026-12-31", category: "housing" };
    const form = billToFormValues(bill, "2027-02-10");
    expect(form.dueDate).toBe("2027-02-28");
    const r = validateBillForm({ ...form, name: "Rent and water" }, meta, "2027-02-10", bill);
    expect(r.ok && r.bill.dueDate).toBe("2026-12-31");
  });
});

describe("the extra-payment simulator", () => {
  const mortgage = build(
    values({ type: "mortgage", name: "House", amount: "300000", apr: "6.5", term: "360", startDate: "2023-05-15", paymentDay: "1" }),
  );
  const none = { monthly: "", lump: "", lumpDate: TODAY };
  const run = (debt: Debt, patch: Partial<typeof none>) => {
    const r = simulateExtra(debt, { ...none, ...patch }, TODAY);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    return r.simulation;
  };

  it("says when it's done, instead of when, and what it saves", () => {
    const s = run(mortgage, { monthly: "100" });
    expect(s.sentence).toMatch(/^Pay \$100 more a month: done [A-Z][a-z]{2} 20\d\d instead of May 2053, saves \$\d\d,\d{3} in interest\.$/);
    expect(s.changed).toBe(true);
    expect(s.sentence).toContain(shortMonth(s.after.payoffDate!));
    // Payments already made aren't touched.
    expect(s.after.rows.slice(0, 43)).toEqual(s.before.rows.slice(0, 43));
  });

  it("nothing typed: no sentence, nothing to save, and the debt is as it was", () => {
    const copy = structuredClone(mortgage);
    const s = run(mortgage, {});
    expect(s).toMatchObject({ sentence: null, changed: false });
    run(mortgage, { monthly: "250", lump: "1000" });
    expect(mortgage).toEqual(copy);
  });

  it("a one-time payment, alone and with a monthly extra", () => {
    expect(run(mortgage, { lump: "5000", lumpDate: "2027-01-01" }).sentence).toMatch(/^Pay \$5,000 on Jan 1, 2027: done /);
    expect(run(mortgage, { monthly: "99.50", lump: "5000" }).sentence).toMatch(/^Pay \$99\.50 more a month and \$5,000 on Dec 22: done /);
  });

  it("with an extra already saved, the same amount isn't a change and still says what it saves", () => {
    const saved = { ...mortgage, monthlyExtras: [{ from: "2026-06-01", cents: 100_00 }] };
    const s = run(saved, { monthly: "100" });
    expect(s.changed).toBe(false);
    expect(s.sentence).toMatch(/saves/);
    expect(run(saved, { monthly: "" })).toMatchObject({ changed: true, extras: { monthly: [{ from: "2026-06-01", cents: 100_00 }, { from: TODAY, cents: 0 }] } });
  });

  it("a card that never ends, and an extra that ends it", () => {
    const card = build(values({ type: "card", amount: "5000", apr: "24", payment: "90" }));
    expect(run(card, { monthly: "5" }).sentence).toBe("Pay $5 more a month: this payment never pays it off.");
    expect(run(card, { monthly: "110" }).sentence).toMatch(/^Pay \$110 more a month: done [A-Z][a-z]{2} 20\d\d\. Without it, this payment never pays it off\.$/);
  });

  it("refuses amounts and dates it can't use", () => {
    const r = simulateExtra(mortgage, { monthly: "abc", lump: "10", lumpDate: "2026-01-01" }, TODAY);
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["lumpDate", "monthly"]);
  });

  it("never uses judgment words", () => {
    for (const patch of [{ monthly: "1" }, { monthly: "2000" }, { lump: "300000" }]) {
      expect(run(mortgage, patch).sentence!.toLowerCase()).not.toMatch(/\b(bad|good|great|smart|should|careful|warning|wise)\b|!/);
    }
  });
});
