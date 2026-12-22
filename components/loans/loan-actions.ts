"use client";

import { showUndoToast } from "@/components/toast";
import type { Extras } from "@/lib/loans";
import { deleteBill, deleteDebt, getBill, getDebt, putBill, putDebt } from "@/lib/repo";
import type { Bill, Debt } from "@/lib/types";

/*
 * Changes to a loan, card or bill, each with an Undo toast that puts the
 * record back exactly as it was. A failed write throws before any toast.
 */

export async function updateDebtWithUndo(next: Debt, title = `${next.name} saved`) {
  const before = await getDebt(next.id);
  await putDebt(next);
  if (before) showUndoToast(title, () => putDebt(before));
}

export async function saveExtrasWithUndo(id: string, extras: Required<Extras>, title: string) {
  const debt = await getDebt(id);
  if (!debt) return;
  await updateDebtWithUndo(
    { ...debt, monthlyExtras: extras.monthly, lumpSums: extras.lumpSums },
    title,
  );
}

export async function deleteDebtWithUndo(id: string) {
  const before = await getDebt(id);
  await deleteDebt(id);
  if (before) showUndoToast(`${before.name} deleted`, () => putDebt(before));
}

export async function updateBillWithUndo(next: Bill) {
  const before = await getBill(next.id);
  await putBill(next);
  if (before) showUndoToast(`${next.name} saved`, () => putBill(before));
}

export async function deleteBillWithUndo(id: string) {
  const before = await getBill(id);
  await deleteBill(id);
  if (before) showUndoToast(`${before.name} deleted`, () => putBill(before));
}
