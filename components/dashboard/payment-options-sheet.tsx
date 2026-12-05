"use client";

import { CheckIcon, PencilIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import type { ComingUpRow } from "@/lib/coming-up";
import { formatCents, formatDueDate } from "@/lib/format";
import type { ISODate } from "@/lib/types";
import { planHref } from "./coming-up-card";

/**
 * A Coming up payment's options, in the bottom sheet: Mark paid, Extra
 * payment (the plan page's panel) and Edit plan. Drag the handle down, Esc,
 * or the close button closes it.
 */
export default function PaymentOptionsSheet({
  row,
  today,
  onClose,
  onMarkPaid,
}: {
  row: ComingUpRow | null;
  today: ISODate;
  onClose: () => void;
  onMarkPaid: (row: ComingUpRow) => void;
}) {
  // Keeps the last row while the sheet slides away.
  const [shown, setShown] = useState(row);
  if (row && row !== shown) setShown(row);
  const r = row ?? shown;
  const option =
    "press flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] font-semibold hover:bg-surface-2";
  return (
    <BottomSheet
      open={row !== null}
      onOpenChange={(open) => !open && onClose()}
      title={r ? r.merchant : "Payment"}
    >
      {r && (
        <>
          <p className="-mt-1 mb-3 text-sm text-muted">
            {formatCents(r.payment.amountCents)}, due{" "}
            {formatDueDate(r.payment.dueDate, today)}
          </p>
          <div className="flex flex-col gap-1">
            <button
              type="button"
              className={option}
              onClick={() => onMarkPaid(r)}
            >
              <CheckIcon aria-hidden className="size-5 text-paid" /> Mark paid
            </button>
            <Link
              href={`${planHref(r.planId)}#extra-payment`}
              className={option}
              onClick={onClose}
            >
              <PlusIcon aria-hidden className="size-5 text-amber-text" /> Extra
              payment
            </Link>
            <Link
              href={`/plans/edit?id=${encodeURIComponent(r.planId)}`}
              className={option}
              onClick={onClose}
            >
              <PencilIcon aria-hidden className="size-5 text-muted" /> Edit plan
            </Link>
          </div>
        </>
      )}
    </BottomSheet>
  );
}
