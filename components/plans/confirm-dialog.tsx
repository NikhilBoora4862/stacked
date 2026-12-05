"use client";

import dynamic from "next/dynamic";
import { useIdleOrNow } from "@/components/lazy";

export type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  /** An extra line under the description, part of what's announced. */
  note?: string | null;
  confirmLabel: string;
  onConfirm: () => void;
};

// Base UI's AlertDialog loads when the browser is idle, or when it opens.
const ConfirmDialogImpl = dynamic(() => import("./confirm-dialog-impl"), {
  ssr: false,
});

/** Controlled confirm dialog used for delete and for clearing statuses. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  return useIdleOrNow(props.open) ? <ConfirmDialogImpl {...props} /> : null;
}
