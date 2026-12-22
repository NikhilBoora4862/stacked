import type { ColumnMapping, StatementSummary } from "./statement";

/*
 * What an import says, and the column-mapping check: the small pieces the
 * page needs, apart from the parser (lib/statement.ts), which runs in the
 * worker and stays out of the page's JavaScript.
 */

/** Why a mapping can't be used, or null. */
export function mappingError(m: ColumnMapping): string | null {
  const split = m.debit !== undefined || m.credit !== undefined;
  if (split && (m.debit === undefined || m.credit === undefined)) return "Choose both a Debit and a Credit column.";
  if (!split && m.amount === undefined) return "Choose the Amount column.";
  const used = [m.date, m.description, ...(split ? [m.debit!, m.credit!] : [m.amount!])];
  if (new Set(used).size !== used.length) return "Choose a different column for each.";
  return null;
}

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}

/**
 * "412 charges read. Set aside: 3 card payments, 2 transfers, 5 refunds
 * and credits, 1 pending." Only the kinds the file has are named.
 */
export function summaryText(s: StatementSummary): string {
  const aside = [
    s.payments && plural(s.payments, "card payment", "card payments"),
    s.transfers && plural(s.transfers, "transfer", "transfers"),
    s.refunds && plural(s.refunds, "refund or credit", "refunds and credits"),
    s.pending && `${s.pending.toLocaleString("en-US")} pending`,
  ].filter(Boolean) as string[];
  const parts = [`${plural(s.charges, "charge", "charges")} read.`];
  if (aside.length) {
    parts.push(
      `Set aside: ${aside.length === 1 ? aside[0] : `${aside.slice(0, -1).join(", ")} and ${aside.at(-1)}`}.`,
    );
  }
  if (s.skipped) parts.push(`${plural(s.skipped, "row", "rows")} had no date or amount and ${s.skipped === 1 ? "was" : "were"} skipped.`);
  return parts.join(" ");
}

/**
 * After storing an import: "Added 120 transactions. 22 were already
 * imported." or "Nothing new: all 142 were already imported."
 */
export function importedText({ added, alreadyHad }: { added: number; alreadyHad: number }): string {
  const n = (x: number) => x.toLocaleString("en-US");
  if (added === 0 && alreadyHad === 0) return "No transactions to add.";
  if (added === 0) return `Nothing new: ${alreadyHad === 1 ? "that transaction was" : `all ${n(alreadyHad)} were`} already imported.`;
  const first = `Added ${plural(added, "transaction", "transactions")}.`;
  if (alreadyHad === 0) return first;
  return `${first} ${n(alreadyHad)} ${alreadyHad === 1 ? "was" : "were"} already imported.`;
}

/** "Chase card: 412 charges read. ..." for one file, by its bank or its name. */
export function fileResultText(name: string, bank: string | null, summary: StatementSummary): string {
  return `${bank ?? name}: ${summaryText(summary)}`;
}
