import { describe, expect, it } from "vitest";
import { paycheckAfterBnpl } from "@/lib/coming-up";
import { buildStatTiles } from "@/lib/dashboard";
import { buildDemoData, demoItems } from "@/lib/demo";
import { formatCents } from "@/lib/format";
import { flowLayout, paycheckFlow, type PaycheckFlow } from "@/lib/paycheck-flow";
import {
  leftForEverythingElse,
  loansCountedLine,
  PREVIEW_PLAN_ID,
  simulatePlan,
  simulationSentence,
} from "@/lib/simulate";
import { buildPaycheckView } from "@/lib/paycheck";
import type { Bill, Plan } from "@/lib/types";

/*
 * What's left of a paycheck is worked out once and shown in four places:
 * the dashboard's tile, the paycheck chart, the Paycheck page and Can I
 * afford it? They must agree to the cent, with and without loans and bills.
 */

const TODAY = "2026-12-01";
const purchase: Plan = {
  id: "x",
  provider: "affirm",
  merchant: "This purchase",
  purchaseCents: 500_01,
  planType: "pay_in_4",
  startDate: TODAY,
  installmentCount: 4,
  firstPaymentAtPurchase: true,
  createdAt: "",
};

type What = "none" | "loans and bills" | "more than the checks";

function loansFor(what: What, today: string) {
  const data = buildDemoData(today);
  const debts = data.debts ?? [];
  const bills = data.bills ?? [];
  if (what === "none") return { debts: [], bills: [] };
  if (what === "loans and bills") return { debts, bills };
  const rent: Bill = { ...bills[0], id: "rent", name: "Rent", amountCents: 1_100_00 };
  return { debts, bills: [...bills, rent] };
}

/** The chart's "Left for everything else", as drawn. */
const leftInChart = (flow: PaycheckFlow, today: string) =>
  flowLayout(flow, today).nodes.find((n) => n.id === "kept-out")?.cents ?? 0;

const DAYS = ["2026-12-01", "2026-12-04", "2026-12-22", "2027-01-31", "2027-02-28", "2028-02-29"];

describe.each(["none", "loans and bills", "more than the checks"] as const)("with %s", (what) => {
  it.each(DAYS)("Can I afford it? starts from the chart's Left for everything else on %s", (today) => {
    const { items, paySchedule } = demoItems(today);
    const loans = loansFor(what, today);
    const sim = simulatePlan({
      items,
      subscriptions: [],
      ...loans,
      schedule: paySchedule,
      plan: { ...purchase, startDate: today },
      today,
    });
    const checks = sim.paychecks!;
    const flow = paycheckFlow(items, paySchedule, today, 2, loans);
    const left = leftForEverythingElse(checks);

    expect(left.beforeCents).toBe(leftInChart(flow, today));
    checks.forEach((c, i) => {
      expect(Math.max(0, c.before.leftCents)).toBe(flow.paychecks[i].keptCents);
      expect(c.loansCents).toBe(flow.paychecks[i].loansDueCents);
      expect(c.loans.reduce((sum, l) => sum + l.cents, 0)).toBe(c.loansCents);
    });

    const tile = buildStatTiles(items, today, paySchedule, loans).find((t) => t.key === "left")!;
    expect(tile.cents).toBe(checks[0].before.leftCents);
    expect(tile.context).toBe(
      what === "none" ? "of $1,150.00 after BNPL" : "of $1,150.00 after BNPL, loans and bills",
    );

    // The "after" is the chart drawn under it on /check.
    const preview = paycheckFlow(
      [...items, { plan: sim.plan!, payments: sim.payments }],
      paySchedule,
      today,
      2,
      { ...loans, previewPlanId: PREVIEW_PLAN_ID },
    );
    expect(left.afterCents).toBe(leftInChart(preview, today));
  });
});

describe.each(["none", "loans and bills", "more than the checks"] as const)("with %s", (what) => {
  it.each(DAYS)("the Paycheck page, the tile and the chart leave the same on %s", (today) => {
    const { items, paySchedule } = demoItems(today);
    const loans = loansFor(what, today);
    const page = buildPaycheckView(items, paySchedule, today, loans).paychecks;
    const flow = paycheckFlow(items, paySchedule, today, page.length, loans);
    const two = paycheckFlow(items, paySchedule, today, 2, loans);
    const tile = buildStatTiles(items, today, paySchedule, loans).find((t) => t.key === "left")!;

    expect(page).toHaveLength(6);
    expect(page[0].leftCents).toBe(tile.cents);
    page.forEach((c, i) => {
      const drawn = flow.paychecks[i];
      expect(c.payDate).toBe(drawn.payDate);
      expect(c.loansDueCents).toBe(drawn.loansDueCents);
      // The chart splits a short check into nothing kept and a shortfall.
      expect(c.leftCents).toBe(drawn.keptCents - drawn.shortfallCents);
      expect(c.leftCents).toBe(c.netPayCents - c.committedCents - c.loansDueCents);
    });
    // The two checks in the chart, against its "Left for everything else".
    const kept = page.slice(0, 2).reduce((s, c) => s + Math.max(0, c.leftCents), 0);
    expect(kept).toBe(leftInChart(two, today));
  });
});

describe("in words", () => {
  const { items, paySchedule } = demoItems(TODAY);

  it("the phone's paycheck line takes loans and bills off too", () => {
    const loans = loansFor("loans and bills", TODAY);
    const line = paycheckAfterBnpl(items, paySchedule, TODAY, loans);
    const [check] = paycheckFlow(items, paySchedule, TODAY, 2, loans).paychecks;
    expect(line.label).toBe("Friday's paycheck, after BNPL, loans and bills");
    expect(line.amount).toBe(formatCents(check.keptCents) + " left");
    expect(paycheckAfterBnpl(items, paySchedule, TODAY).label).toBe("Friday's paycheck, after BNPL");
  });

  it("lists what it counted, and says when loans and bills make a check short", () => {
    const rent: Bill = {
      id: "rent",
      name: "Rent",
      amountCents: 1_100_00,
      frequency: "monthly",
      dueDate: "2026-12-05",
      category: "housing",
      createdAt: "",
    };
    const sim = simulatePlan({
      items,
      subscriptions: [],
      bills: [rent],
      schedule: paySchedule,
      plan: purchase,
      today: TODAY,
    });
    const [first, second] = sim.paychecks!;
    expect(loansCountedLine(first)).toBe("Loans and bills counted, $1,100.00: Rent $1,100.00");
    expect(loansCountedLine(second)).toBeNull();
    const sentence = simulationSentence(sim, TODAY)!;
    expect(sentence.tone).toBe("red");
    expect(sentence.text).toContain("and $1,100.00 of loans and bills is also due.");
  });
});
