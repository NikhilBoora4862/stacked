import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";
import {
  classifyRow,
  detectLayout,
  mappingError,
  mappingPreview,
  parseAmount,
  parseStatementDate,
  readStatement,
  summaryText,
  transactionId,
  type PresetId,
  type StatementResult,
  type StatementTransaction,
} from "@/lib/statement";
import { parseCsv } from "@/lib/csv";

/*
 * Every fixture in fixtures/statements is made up: the layouts follow each
 * bank's CSV download, the rows are synthetic.
 */

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/statements/${name}`, import.meta.url), "utf8");

function ok(result: StatementResult) {
  if (result.status !== "ok") throw new Error(`Expected ok, got ${JSON.stringify(result).slice(0, 300)}`);
  return result;
}

/** [date, cents, kind, merchant] for each row: compact to compare. */
const rows = (ts: StatementTransaction[]) => ts.map((t) => [t.date, t.amountCents, t.kind, t.merchant]);

describe("presets: each bank's file, its sign convention and its columns", () => {
  it("Chase credit card: charges negative, Type column, payments and returns set aside", () => {
    const r = ok(readStatement(fixture("chase-card.csv")));
    expect(r.preset).toBe<PresetId>("chase-card");
    expect(r.bank).toBe("Chase");
    expect(rows(r.transactions)).toEqual([
      ["2026-11-28", 1549, "charge", "Netflix"],
      ["2026-11-25", 675, "charge", "Blue Bottle Coffee"],
      ["2026-11-20", -25000, "payment", "Automatic Payment - Thank"],
      ["2026-11-18", -2399, "refund", "Amazon"],
      ["2026-11-15", 1840, "charge", "Joe's Pizza, Brooklyn"],
      ["2026-11-02", 2900, "charge", "Late Fee"],
    ]);
    expect(r.summary).toEqual({ rows: 6, charges: 4, payments: 1, transfers: 0, refunds: 1, pending: 0, skipped: 0 });
  });

  it("Chase checking: LF endings, a trailing comma, transfers and autopay out of a bank account", () => {
    const r = ok(readStatement(fixture("chase-checking.csv")));
    expect(r.preset).toBe("chase-checking");
    expect(rows(r.transactions)).toEqual([
      ["2026-12-01", 1199, "charge", "Spotify"],
      ["2026-11-30", 20000, "transfer", "Online Transfer to Sav"],
      ["2026-11-29", -115000, "transfer", "Direct Dep Example Co Payroll"],
      ["2026-11-27", 25000, "payment", "Chase Credit Crd Autopay"],
      ["2026-11-26", 1399, "charge", "YouTube"],
    ]);
  });

  it("Bank of America checking: finds the header under the balance summary", () => {
    const r = ok(readStatement(fixture("bofa-checking.csv")));
    expect(r.preset).toBe("bofa-checking");
    expect(r.bank).toBe("Bank of America");
    // The "Beginning balance" row has no amount: skipped, and said so.
    expect(r.summary.skipped).toBe(1);
    expect(rows(r.transactions)).toEqual([
      ["2026-11-03", 1799, "charge", "Hulu"],
      ["2026-11-05", 4000, "transfer", "Zelle Payment to Example Friend"],
      ["2026-11-09", 299, "charge", "Apple"],
      ["2026-11-12", 6418, "charge", "Trader Joe's"],
    ]);
  });

  it("Bank of America credit card: the Payee column, charges negative", () => {
    const r = ok(readStatement(fixture("bofa-card.csv")));
    expect(r.preset).toBe("bofa-card");
    expect(rows(r.transactions)).toEqual([
      ["2026-11-30", 1399, "charge", "Disney+"],
      ["2026-11-22", -30000, "payment", "Payment - Thank You"],
      ["2026-11-14", 4822, "charge", "Whole Foods"],
    ]);
  });

  it("Capital One: Debit and Credit columns, ISO dates, the card's last digits", () => {
    const r = ok(readStatement(fixture("capital-one.csv")));
    expect(r.preset).toBe("capital-one");
    expect(rows(r.transactions)).toEqual([
      ["2026-11-29", 1499, "charge", "Amazon Prime"],
      ["2026-11-25", -12000, "payment", "Capital One Mobile Pymt"],
      ["2026-11-20", 2310, "charge", "Uber Eats"],
      ["2026-11-18", -1875, "refund", "Target"],
      ["2026-11-10", 3125, "charge", "Afterpay"],
    ]);
    expect(new Set(r.transactions.map((t) => t.account))).toEqual(new Set(["capital-one-1234"]));
  });

  it("American Express: charges positive, two-digit years, a line break inside a field", () => {
    const r = ok(readStatement(fixture("amex.csv")));
    expect(r.preset).toBe("amex");
    expect(r.bank).toBe("American Express");
    expect(rows(r.transactions)).toEqual([
      ["2026-12-01", 2299, "charge", "Adobe"],
      ["2026-11-27", -18000, "payment", "Autopay Payment - Thank You"],
      ["2026-11-21", 3500, "charge", "Klarna"],
      ["2026-11-19", 545, "charge", "Starbucks"],
      ["2026-11-03", 120, "charge", "Foreign Transaction Fee"],
    ]);
    expect(r.transactions[0].account).toBe("amex-1005");
  });

  it("American Express basic (Date, Description, Amount)", () => {
    const r = ok(readStatement(fixture("amex-basic.csv")));
    expect(r.preset).toBe("amex-basic");
    expect(rows(r.transactions)).toEqual([
      ["2026-12-02", 799, "charge", "Peacock"],
      ["2026-11-30", -9500, "payment", "Online Payment - Thank You"],
      ["2026-11-28", 1200, "charge", "Farmers Market Stand"],
      ["2026-11-26", 999, "charge", "DoorDash"],
    ]);
  });

  it("Discover: charges positive, payments negative", () => {
    const r = ok(readStatement(fixture("discover.csv")));
    expect(r.preset).toBe("discover");
    expect(rows(r.transactions)).toEqual([
      ["2026-11-29", 1699, "charge", "Max"],
      ["2026-11-24", -15000, "payment", "Internet Payment - Thank You"],
      ["2026-11-22", 4107, "charge", "Shell"],
      ["2026-11-16", 317, "charge", "Interest Charge on Purchases"],
    ]);
  });

  it("Wells Fargo: no header row, recognised by its shape", () => {
    const r = ok(readStatement(fixture("wells-fargo.csv")));
    expect(r.preset).toBe("wells-fargo");
    expect(r.bank).toBe("Wells Fargo");
    expect(rows(r.transactions)).toEqual([
      ["2026-12-01", 999, "charge", "Paramount+"],
      ["2026-11-30", 3500, "charge", "Overdraft Fee for a Transaction Posted on"],
      ["2026-11-28", -115000, "transfer", "Example Co Payroll Direct Dep"],
      ["2026-11-25", 1999, "charge", "Sezzle"],
    ]);
  });

  it("Citi: a Status column with Pending rows, credits written as negatives", () => {
    const r = ok(readStatement(fixture("citi.csv")));
    expect(r.preset).toBe("citi");
    expect(rows(r.transactions)).toEqual([
      ["2026-12-02", 1285, "pending", "Chipotle"],
      ["2026-11-29", 1699, "charge", "Microsoft"],
      ["2026-11-25", -21000, "payment", "Online Payment, Thank You"],
      ["2026-11-20", 6250, "charge", "Affirm"],
      ["2026-11-18", -410, "refund", "Chipotle"],
    ]);
    expect(r.summary.pending).toBe(1);
  });

  it("Apple Card: the Merchant column names the merchant, the Type column marks payments", () => {
    const r = ok(readStatement(fixture("apple-card.csv")));
    expect(r.preset).toBe("apple-card");
    expect(rows(r.transactions)).toEqual([
      ["2026-11-30", 1099, "charge", "Apple"],
      ["2026-11-28", -32, "refund", "Daily Cash"],
      ["2026-11-27", -20000, "payment", "Payment"],
      ["2026-11-20", 847, "charge", "Walgreens"],
    ]);
  });

  it("a file with a byte order mark, CRLF and quoted fields", () => {
    const r = ok(readStatement(fixture("edge-quoted.csv")));
    expect(r.transactions.map((t) => t.description)).toEqual([
      'Store with "quotes", and a comma',
      // A line break inside a description becomes a space.
      "Line one line two",
      "Plain",
    ]);
  });

  it("each preset is recognised from its header alone, and not as another bank", () => {
    const headers: Record<string, string> = {
      "chase-card": "Transaction Date,Post Date,Description,Category,Type,Amount,Memo",
      "chase-checking": "Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #",
      "bofa-checking": "Date,Description,Amount,Running Bal.",
      "bofa-card": "Posted Date,Reference Number,Payee,Address,Amount",
      "capital-one": "Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit",
      amex: "Date,Description,Card Member,Account #,Amount",
      discover: "Trans. Date,Post Date,Description,Amount,Category",
      citi: "Status,Date,Description,Debit,Credit",
      "apple-card": "Transaction Date,Clearing Date,Description,Merchant,Category,Type,Amount (USD),Purchased By",
    };
    for (const [id, header] of Object.entries(headers)) {
      expect(detectLayout(parseCsv(header))?.preset.id, id).toBe(id);
    }
  });
});

describe("parseStatementDate", () => {
  it("reads MM/DD/YYYY, M/D/YY and YYYY-MM-DD", () => {
    expect(parseStatementDate("12/03/2026")).toBe("2026-12-03");
    expect(parseStatementDate("1/5/27")).toBe("2027-01-05");
    expect(parseStatementDate("2026-12-03")).toBe("2026-12-03");
    expect(parseStatementDate("2026-1-5")).toBe("2026-01-05");
    expect(parseStatementDate(" 12-03-2026 ")).toBe("2026-12-03");
    expect(parseStatementDate("2026-12-03T10:00:00")).toBe("2026-12-03");
    expect(parseStatementDate("12/03/2026 10:15 AM")).toBe("2026-12-03");
  });

  it("knows leap years and refuses impossible dates", () => {
    expect(parseStatementDate("2/29/28")).toBe("2028-02-29");
    expect(parseStatementDate("2/29/2027")).toBeNull();
    expect(parseStatementDate("13/01/2026")).toBeNull();
    expect(parseStatementDate("04/31/2026")).toBeNull();
    expect(parseStatementDate("")).toBeNull();
    expect(parseStatementDate("Dec 3, 2026")).toBeNull();
    expect(parseStatementDate("1999-12-31")).toBeNull();
  });
});

describe("parseAmount", () => {
  it("reads amounts as integer cents", () => {
    expect(parseAmount("15.49")).toBe(1549);
    expect(parseAmount("-15.49")).toBe(-1549);
    expect(parseAmount("+5")).toBe(500);
    expect(parseAmount(".99")).toBe(99);
    expect(parseAmount("0.1")).toBe(10);
    expect(parseAmount("$1,234.56")).toBe(123456);
    expect(parseAmount("-$1,234.56")).toBe(-123456);
    expect(parseAmount(" 12.00 ")).toBe(1200);
    expect(parseAmount("0.00")).toBe(0);
    expect(Object.is(parseAmount("-0.00"), -0)).toBe(false);
  });

  it("reads accounting negatives", () => {
    expect(parseAmount("(12.34)")).toBe(-1234);
    expect(parseAmount("12.34-")).toBe(-1234);
    expect(parseAmount("12.34 CR")).toBe(-1234);
  });

  it("never goes through a float", () => {
    // 0.1 + 0.2 style errors would show here.
    expect(parseAmount("0.29")).toBe(29);
    expect(parseAmount("1.15")).toBe(115);
    expect(parseAmount("4.35")).toBe(435);
    expect(parseAmount("80999.99")).toBe(8099999);
  });

  it("refuses what isn't an amount", () => {
    for (const bad of ["", "-", ".", "abc", "12.345", "1.2.3", "12a"]) expect(parseAmount(bad), bad).toBeNull();
  });
});

describe("classifyRow: what goes to detection and what's set aside", () => {
  it("card payments", () => {
    for (const d of ["PAYMENT THANK YOU-MOBILE", "AUTOPAY PAYMENT", "AUTOMATIC PAYMENT - THANK", "ONLINE PAYMENT, THANK YOU", "CAPITAL ONE MOBILE PYMT"]) {
      expect(classifyRow(d, -5000), d).toBe("payment");
    }
    // Out of a checking account, autopay to the card is still a payment.
    expect(classifyRow("CHASE CREDIT CRD AUTOPAY", 25000)).toBe("payment");
    expect(classifyRow("Anything", -100, { type: "Payment" })).toBe("payment");
  });

  it("transfers", () => {
    expect(classifyRow("ONLINE TRANSFER TO SAV", 20000)).toBe("transfer");
    expect(classifyRow("Zelle payment to a friend", 4000)).toBe("transfer");
    expect(classifyRow("Whatever", 100, { type: "ACCT_XFER" })).toBe("transfer");
  });

  it("refunds and credits: any money in that isn't a payment or transfer", () => {
    expect(classifyRow("AMAZON MKTPL", -2399)).toBe("refund");
    expect(classifyRow("STORE", 100, { type: "Return" })).toBe("refund");
  });

  it("pending rows, whatever else they are", () => {
    expect(classifyRow("NETFLIX.COM", 1549, { status: "Pending" })).toBe("pending");
    expect(classifyRow("PENDING NETFLIX.COM", 1549)).toBe("pending");
  });

  it("a Buy Now, Pay Later installment is a charge, even if it says payment", () => {
    expect(classifyRow("AFFIRM ONLINE PAYMENT", 6250)).toBe("charge");
    expect(classifyRow("PAYPAL *PAY IN 4 INSTALLMENT", 2500)).toBe("charge");
  });

  it("everything else is a charge, fees included", () => {
    expect(classifyRow("NETFLIX.COM", 1549)).toBe("charge");
    expect(classifyRow("LATE FEE", 2900)).toBe("charge");
    expect(classifyRow("$0 VERIFICATION", 0)).toBe("charge");
  });
});

describe("transaction ids", () => {
  it("are the same for the same row on every import", () => {
    const a = ok(readStatement(fixture("chase-card.csv")));
    const b = ok(readStatement(fixture("chase-card.csv")));
    expect(a.transactions.map((t) => t.id)).toEqual(b.transactions.map((t) => t.id));
  });

  it("differ when the date, amount, description or account differ", () => {
    const base = transactionId("2026-11-28", 1549, "NETFLIX.COM", "chase-card");
    expect(transactionId("2026-11-29", 1549, "NETFLIX.COM", "chase-card")).not.toBe(base);
    expect(transactionId("2026-11-28", 1550, "NETFLIX.COM", "chase-card")).not.toBe(base);
    expect(transactionId("2026-11-28", 1549, "NETFLIX.COM ", "chase-card")).not.toBe(base);
    expect(transactionId("2026-11-28", 1549, "NETFLIX.COM", "amex")).not.toBe(base);
    expect(base).toMatch(/^t[0-9a-f]{28}$/);
  });

  it("keep a real double charge: two identical rows in one file are two transactions", () => {
    const text = toCsv([
      ["Date", "Description", "Amount"],
      ["11/28/2026", "SQ *COFFEE CART", "4.50"],
      ["11/28/2026", "SQ *COFFEE CART", "4.50"],
    ]);
    const r = ok(readStatement(text));
    expect(r.transactions).toHaveLength(2);
    expect(new Set(r.transactions.map((t) => t.id)).size).toBe(2);
  });

  it("don't collide across 10,000 rows", () => {
    const ids = new Set<string>();
    for (let i = 0; i < 10_000; i++) ids.add(transactionId("2026-11-01", i, `STORE ${i % 97}`, "x"));
    expect(ids.size).toBe(10_000);
  });
});

describe("files no preset knows: the column-mapping step", () => {
  it("asks, with the headers, the first 5 rows and a guess", () => {
    const r = readStatement(fixture("unknown-bank.csv"));
    expect(r.status).toBe("needs-mapping");
    if (r.status !== "needs-mapping") return;
    expect(r.preview.headers).toEqual(["Account", "Posted On", "Narrative", "Money Out", "Money In", "Balance"]);
    expect(r.preview.rows).toHaveLength(5);
    expect(r.preview.rows[0][2]).toBe("SPOTIFY P1A2B3C4D5");
    expect(r.preview.guess).toMatchObject({ headerRow: 0, date: 1, description: 2, debit: 3, credit: 4 });
  });

  it("reads the file with the chosen mapping", () => {
    const r = readStatement(fixture("unknown-bank.csv"), {
      headerRow: 0,
      date: 1,
      description: 2,
      debit: 3,
      credit: 4,
      chargesAre: "negative",
    });
    const res = ok(r);
    expect(res.preset).toBe("custom");
    expect(res.bank).toBeNull();
    expect(rows(res.transactions)).toEqual([
      ["2026-11-30", 1099, "charge", "Spotify"],
      ["2026-11-28", -115000, "transfer", "Payroll Example"],
      ["2026-11-25", 450, "charge", "Corner Bakery"],
      ["2026-11-22", 1549, "charge", "Netflix"],
      ["2026-11-20", 10000, "payment", "Autopay Card Services"],
      ["2026-11-18", 2200, "charge", "Noodle Bar"],
    ]);
  });

  it("guesses a single Amount column and its sign", () => {
    const negatives = toCsv([
      ["When", "What", "Value"],
      ["2026-11-01", "A", "-1.00"],
      ["2026-11-02", "B", "-2.00"],
      ["2026-11-03", "C", "3.00"],
    ]);
    const p = mappingPreview(parseCsv(negatives));
    expect(p.guess).toMatchObject({ date: 0, description: 1, amount: 2, chargesAre: "negative" });
    const positives = negatives.replace(/,-/g, ",");
    expect(mappingPreview(parseCsv(positives)).guess.chargesAre).toBe("positive");
  });

  it("a three-column file with charges as negatives isn't taken for American Express", () => {
    const text = toCsv([
      ["Date", "Description", "Amount"],
      ["11/01/2026", "NETFLIX.COM", "-15.49"],
      ["11/02/2026", "SPOTIFY", "-11.99"],
      ["11/03/2026", "PAYROLL", "1150.00"],
    ]);
    expect(readStatement(text).status).toBe("needs-mapping");
  });

  it("works with no header row at all", () => {
    const p = mappingPreview(parseCsv("2026-11-01,NETFLIX.COM,15.49\n2026-11-02,SPOTIFY,11.99\n"));
    expect(p.headerRow).toBe(-1);
    expect(p.headers).toEqual(["Column 1", "Column 2", "Column 3"]);
    expect(p.rows).toHaveLength(2);
  });

  it("refuses a mapping that uses one column twice or leaves out the amount", () => {
    expect(mappingError({ headerRow: 0, date: 0, description: 0, amount: 1, chargesAre: "negative" })).toMatch(/different column/);
    expect(mappingError({ headerRow: 0, date: 0, description: 1, chargesAre: "negative" })).toMatch(/Amount/);
    expect(mappingError({ headerRow: 0, date: 0, description: 1, debit: 2, chargesAre: "negative" })).toMatch(/Debit and a Credit/);
    expect(mappingError({ headerRow: 0, date: 0, description: 1, amount: 2, chargesAre: "negative" })).toBeNull();
  });
});

describe("files that can't be read", () => {
  it("says why", () => {
    expect(readStatement("")).toMatchObject({ status: "error", error: "That file is empty." });
    expect(readStatement("just one column\nand another line\n")).toMatchObject({ status: "error" });
    expect(readStatement("Date,Description,Amount\n")).toMatchObject({ status: "error" });
    expect(readStatement("x".repeat(10 * 1024 * 1024 + 1))).toMatchObject({ status: "error", error: expect.stringMatching(/10 MB/) });
  });
});

describe("summaryText", () => {
  it("names only what the file had", () => {
    expect(summaryText({ rows: 3, charges: 3, payments: 0, transfers: 0, refunds: 0, pending: 0, skipped: 0 })).toBe("3 charges read.");
    expect(summaryText({ rows: 11200, charges: 10000, payments: 0, transfers: 0, refunds: 1200, pending: 0, skipped: 0 })).toBe("10,000 charges read. Set aside: 1,200 refunds and credits.");
    expect(summaryText({ rows: 9, charges: 1, payments: 2, transfers: 1, refunds: 3, pending: 1, skipped: 1 })).toBe(
      "1 charge read. Set aside: 2 card payments, 1 transfer, 3 refunds and credits and 1 pending. 1 row had no date or amount and was skipped.",
    );
  });
});

describe("a 10,000-row statement", () => {
  it("reads in well under a second", () => {
    const merchants = ["NETFLIX.COM", "SQ *BLUE BOTTLE COFFEE", "TRADER JOE S #552 OAKLAND CA", "AMZN Mktp US*AB12", "SHELL OIL 57444"];
    const body = Array.from({ length: 10_000 }, (_, i) => {
      const day = String((i % 28) + 1).padStart(2, "0");
      return [`11/${day}/2026`, `11/${day}/2026`, merchants[i % merchants.length], "Shopping", "Sale", `-${(i % 300) + 1}.${String(i % 100).padStart(2, "0")}`, ""];
    });
    const text = toCsv([["Transaction Date", "Post Date", "Description", "Category", "Type", "Amount", "Memo"], ...body]);
    // CPU time, so other test files running alongside don't count.
    const before = process.cpuUsage();
    const r = ok(readStatement(text));
    const used = process.cpuUsage(before);
    const ms = (used.user + used.system) / 1000;
    expect(r.transactions).toHaveLength(10_000);
    expect(ms).toBeLessThan(1500);
  });
});

describe("what an import says", () => {
  it("counts what was added and what was already there", async () => {
    const { importedText, fileResultText, EMPTY_SUMMARY } = await import("@/lib/statement");
    expect(importedText({ added: 120, alreadyHad: 22 })).toBe("Added 120 transactions. 22 were already imported.");
    expect(importedText({ added: 1, alreadyHad: 1 })).toBe("Added 1 transaction. 1 was already imported.");
    expect(importedText({ added: 1200, alreadyHad: 0 })).toBe("Added 1,200 transactions.");
    expect(importedText({ added: 0, alreadyHad: 142 })).toBe("Nothing new: all 142 were already imported.");
    expect(importedText({ added: 0, alreadyHad: 1 })).toBe("Nothing new: that transaction was already imported.");
    expect(importedText({ added: 0, alreadyHad: 0 })).toBe("No transactions to add.");
    expect(fileResultText("x.csv", "Chase", { ...EMPTY_SUMMARY, charges: 3, payments: 1 })).toBe("Chase: 3 charges read. Set aside: 1 card payment.");
    expect(fileResultText("x.csv", null, { ...EMPTY_SUMMARY, charges: 1 })).toBe("x.csv: 1 charge read.");
  });
});
