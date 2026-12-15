"use client";

import { readLastImport, saveLastImport } from "@/lib/last-import";
import { deleteImportedTransactions, dismissFinding, restoreTransactions, undismissFinding } from "@/lib/repo";
import { showUndoToast } from "./toast";

/*
 * Import a statement's changes to stored data, each with its Undo, like
 * the plan actions (components/plan-actions.ts). A failed write throws
 * before any toast.
 */

/** Your data's Delete imported transactions. Undo puts every row back, and the last import date. */
export async function deleteTransactionsWithUndo() {
  const lastImport = readLastImport();
  const removed = await deleteImportedTransactions();
  saveLastImport(null);
  showUndoToast(
    `${removed.length.toLocaleString("en-US")} imported ${removed.length === 1 ? "transaction" : "transactions"} deleted`,
    async () => {
      await restoreTransactions(removed);
      saveLastImport(lastImport);
    },
  );
}

/** "This is normal": the finding is hidden for good, unless Undo. */
export async function dismissWithUndo(id: string, title: string) {
  await dismissFinding(id, new Date().toISOString());
  showUndoToast(`${title}: marked normal`, () => undismissFinding(id));
}
