"use client";

import dynamic from "next/dynamic";
import { useEffectEvent, useLayoutEffect, useState } from "react";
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
  // Left open when its page is left (the browser's Back, say), it closes, so
  // coming back never finds a delete waiting for a tap (see use-visit.ts). The
  // key makes it a new dialog, so it isn't seen closing on return either.
  const [timesLeft, setTimesLeft] = useState(0);
  const pageLeft = useEffectEvent(() => {
    if (!props.open) return;
    props.onOpenChange(false);
    setTimesLeft((n) => n + 1);
  });
  useLayoutEffect(() => () => pageLeft(), []);
  return useIdleOrNow(props.open) ? <ConfirmDialogImpl key={timesLeft} {...props} /> : null;
}
