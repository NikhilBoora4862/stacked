"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import { PlusIcon } from "@/components/icons";
import { navigateWithTransition } from "@/components/page-transitions";
import { NewPlanForm } from "@/components/plans/new-plan";
import { Tip } from "@/components/tip";
import { useMediaQuery } from "@/components/use-media-query";

const PLUS =
  "fixed right-[max(20px,calc(50%-204px))] bottom-[calc(max(24px,env(safe-area-inset-bottom))+88px)] z-30 grid size-[60px] place-items-center rounded-full bg-amber text-on-amber shadow-[0_8px_20px_-6px_rgba(180,83,9,0.55)] press tip-host turn-host lg:hidden";

/**
 * The round amber + on phones and tablets, floating above the bottom nav.
 * Phones (under 768px) open Add plan as a bottom sheet over the current
 * page; tablets go to the full Add plan page. Hidden on the plan forms,
 * where it would only lead back to itself.
 */
export function AddPlanButton() {
  const pathname = usePathname();
  const phone = useMediaQuery("(max-width: 47.98rem)");
  if (pathname === "/plans/new" || pathname === "/plans/edit") return null;
  // In a labelled nav so it sits in a landmark, like the bottom nav.
  return (
    <nav aria-label="Quick add" className="lg:hidden">
      {phone ? (
        <AddPlanSheet />
      ) : (
        <Link href="/plans/new" aria-label="Add a plan" className={PLUS}>
          <PlusIcon size={26} className="turn" />
          <Tip side="left">Add a plan</Tip>
        </Link>
      )}
    </nav>
  );
}

/**
 * Add plan as a sheet (see BottomSheet). Saving opens the new plan.
 */
function AddPlanSheet() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <BottomSheet
      open={open}
      onOpenChange={setOpen}
      title="Add a plan"
      trigger={{
        "aria-label": "Add a plan",
        className: PLUS,
        children: (
          <>
            <PlusIcon size={26} className="turn" />
            <Tip side="left">Add a plan</Tip>
          </>
        ),
      }}
    >
      <NewPlanForm
        onSaved={(plan) => {
          setOpen(false);
          navigateWithTransition(
            `/plans/view?id=${encodeURIComponent(plan.id)}`,
            router,
          );
        }}
      />
    </BottomSheet>
  );
}
