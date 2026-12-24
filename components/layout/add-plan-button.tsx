"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { PlusIcon } from "@/components/icons";
import { useIdleOrNow } from "@/components/lazy";
import { Tip } from "@/components/tip";
import { useMediaQuery } from "@/components/use-media-query";

// The sheet and the whole plan form load when the browser is idle, or on
// the first tap, so they aren't in every page's first-load JavaScript.
const AddPlanSheet = dynamic(() => import("./add-plan-sheet"), { ssr: false });

/** The floating + itself; Subscriptions and Loans reuse it for their own Add. */
export const PLUS =
  "fixed right-[max(20px,calc(50%-204px))] bottom-[calc(max(24px,env(safe-area-inset-bottom))+88px)] z-30 grid size-[60px] place-items-center rounded-full bg-amber text-on-amber shadow-float press tip-host turn-host lg:hidden";

/**
 * The round amber + on phones and tablets, floating above the bottom nav.
 * Phones (under 768px) open Add plan as a bottom sheet over the current
 * page; tablets go to the full Add plan page. Hidden on the plan forms,
 * where it would only lead back to itself, on Subscriptions and Loans, which
 * have their own + for what they list, and on the Account pages, where it
 * would cover a form's own button.
 */
export function AddPlanButton() {
  const pathname = usePathname();
  const phone = useMediaQuery("(max-width: 47.98rem)");
  if (
    pathname === "/plans/new" ||
    pathname === "/plans/edit" ||
    pathname === "/subscriptions" ||
    pathname === "/loans" ||
    pathname.startsWith("/account")
  ) {
    return null;
  }
  // In a labelled nav so it sits in a landmark, like the bottom nav.
  return (
    <nav aria-label="Quick add" className="lg:hidden">
      {phone ? (
        <AddPlanSheetButton />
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
 * The + that opens Add plan as a sheet (add-plan-sheet.tsx). Saving opens
 * the new plan; closing returns focus here.
 */
function AddPlanSheetButton() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const load = useIdleOrNow(open);
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label="Add a plan"
        aria-haspopup="dialog"
        className={PLUS}
        onClick={() => setOpen(true)}
      >
        <PlusIcon size={26} className="turn" />
        <Tip side="left">Add a plan</Tip>
      </button>
      {load && (
        <AddPlanSheet open={open} onOpenChange={setOpen} returnFocus={button} />
      )}
    </>
  );
}
