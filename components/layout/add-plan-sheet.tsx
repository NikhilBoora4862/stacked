"use client";

import { useRouter } from "next/navigation";
import type { RefObject } from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import { navigateWithTransition } from "@/components/page-transitions";
import { NewPlanForm } from "@/components/plans/new-plan";

/** Add plan as a sheet (see BottomSheet). Saving opens the new plan. */
export default function AddPlanSheet({
  open,
  onOpenChange,
  returnFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocus: RefObject<HTMLElement | null>;
}) {
  const router = useRouter();
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Add a plan"
      returnFocus={returnFocus}
    >
      <NewPlanForm
        onSaved={(plan) => {
          onOpenChange(false);
          navigateWithTransition(
            `/plans/view?id=${encodeURIComponent(plan.id)}`,
            router,
          );
        }}
      />
    </BottomSheet>
  );
}
