"use client";

import { useState, type ReactNode } from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import { showToast } from "@/components/toast";
import { billToFormValues, defaultBillValues } from "@/lib/bill-form";
import { debtToFormValues, defaultDebtValues, type DebtFormValues } from "@/lib/debt-form";
import { putBill, putDebt } from "@/lib/repo";
import type { Bill, Debt, ISODate } from "@/lib/types";
import { BillForm } from "./bill-form";
import { DebtForm } from "./debt-form";
import { deleteBillWithUndo, deleteDebtWithUndo, updateBillWithUndo, updateDebtWithUndo } from "./loan-actions";

/**
 * Add or edit a loan or card, in the same bottom sheet as Add plan.
 * `editing` null means Add. `initialValues` fills in Add (Import a
 * statement's Add this loan); `onAdded` hears about it once it's saved.
 * `onDelete` replaces the plain delete (the loan's own page also leaves).
 */
export function DebtSheet({
  open,
  onOpenChange,
  editing,
  today,
  initialValues,
  onAdded,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Debt | null;
  today: ISODate;
  initialValues?: DebtFormValues;
  onAdded?: (debt: Debt) => void;
  onDelete?: (id: string) => Promise<void>;
}) {
  const close = () => onOpenChange(false);
  return (
    <RecordSheet
      open={open}
      onOpenChange={onOpenChange}
      record={{ editing, initialValues }}
      title={({ editing }) => (editing ? `Edit ${editing.name}` : "Add a loan or card")}
    >
      {({ editing, initialValues }, meta) => (
        <DebtForm
          initialValues={
            editing ? debtToFormValues(editing, today) : (initialValues ?? defaultDebtValues(today))
          }
          meta={editing ?? meta}
          existing={editing ?? undefined}
          today={today}
          onSubmit={async (debt, saved) => {
            if (editing) await updateDebtWithUndo(debt);
            else await putDebt(debt);
            await saved();
            close();
            if (!editing) {
              showToast(`${debt.name} added`);
              onAdded?.(debt);
            }
          }}
          onDelete={
            editing
              ? async () => {
                  await (onDelete ?? deleteDebtWithUndo)(editing.id);
                  close();
                }
              : undefined
          }
        />
      )}
    </RecordSheet>
  );
}

/** Add or edit a bill. */
export function BillSheet({
  open,
  onOpenChange,
  editing,
  today,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Bill | null;
  today: ISODate;
}) {
  const close = () => onOpenChange(false);
  return (
    <RecordSheet
      open={open}
      onOpenChange={onOpenChange}
      record={editing}
      title={(bill) => (bill ? `Edit ${bill.name}` : "Add a bill")}
    >
      {(bill, meta) => (
        <BillForm
          initialValues={bill ? billToFormValues(bill, today) : defaultBillValues(today)}
          meta={bill ?? meta}
          existing={bill ?? undefined}
          today={today}
          onSubmit={async (next, saved) => {
            if (bill) await updateBillWithUndo(next);
            else await putBill(next);
            await saved();
            close();
            if (!bill) showToast(`${next.name} added`);
          }}
          onDelete={
            bill
              ? async () => {
                  await deleteBillWithUndo(bill.id);
                  close();
                }
              : undefined
          }
        />
      )}
    </RecordSheet>
  );
}

type Meta = { id: string; createdAt: string };

/**
 * The sheet itself. A fresh form each time it opens, and the same one (and
 * the same record) kept while it slides closed. It loads on demand, so it
 * can mount already open: that's an opening too.
 */
function RecordSheet<T>({
  open,
  onOpenChange,
  record,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: T;
  title: (record: T) => string;
  children: (record: T, meta: Meta) => ReactNode;
}) {
  const [session, setSession] = useState({ open, count: open ? 1 : 0, record });
  if (open !== session.open) {
    setSession(open ? { open, count: session.count + 1, record } : { ...session, open });
  }
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={title(session.record)}>
      {session.count > 0 && (
        <WithMeta key={session.count}>{(meta) => children(session.record, meta)}</WithMeta>
      )}
    </BottomSheet>
  );
}

/** The new record's id and creation time, fixed for as long as the form is up. */
function WithMeta({ children }: { children: (meta: Meta) => ReactNode }) {
  const [meta] = useState(() => ({
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  }));
  return children(meta);
}
