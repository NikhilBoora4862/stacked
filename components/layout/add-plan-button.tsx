"use client";

import { Drawer } from "@base-ui/react/drawer";
import { XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { PlusIcon } from "@/components/icons";
import { NewPlanForm } from "@/components/plans/new-plan";
import { useMediaQuery } from "@/components/use-media-query";

const PLUS =
  "fixed right-[max(20px,calc(50%-204px))] bottom-[calc(max(24px,env(safe-area-inset-bottom))+88px)] z-30 grid size-[60px] place-items-center rounded-full bg-amber text-on-amber shadow-[0_8px_20px_-6px_rgba(180,83,9,0.55)] transition-transform duration-(--motion-fast) ease-motion active:scale-[.97] lg:hidden";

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
          <PlusIcon size={26} />
        </Link>
      )}
    </nav>
  );
}

/**
 * Add plan as a sheet: a drag handle, swipe down (or Esc, or the close
 * button) to close. Saving opens the new plan. The sheet follows the
 * finger while swiping and otherwise moves on the shared motion curve.
 */
function AddPlanSheet() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <Drawer.Root open={open} onOpenChange={setOpen} swipeDirection="down">
      <Drawer.Trigger aria-label="Add a plan" className={PLUS}>
        <PlusIcon size={26} />
      </Drawer.Trigger>
      <Drawer.VirtualKeyboardProvider>
        <Drawer.Portal>
          <Drawer.Backdrop className="fixed inset-0 z-50 min-h-dvh bg-black/40 opacity-[calc(1-var(--drawer-swipe-progress))] transition-opacity duration-(--motion-base) ease-motion data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:duration-0" />
          <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
            <Drawer.Popup className="flex max-h-[92dvh] w-full flex-col rounded-t-3xl border-t border-line bg-background text-ink shadow-[0_-12px_40px_-12px_rgba(22,24,29,0.35)] outline-none [transform:translateY(var(--drawer-swipe-movement-y))] transition-transform duration-(--motion-base) ease-motion data-ending-style:[transform:translateY(100%)] data-starting-style:[transform:translateY(100%)] data-swiping:duration-0 data-swiping:select-none">
              <div className="relative shrink-0 px-5 pt-3 pb-2 touch-none select-none">
                {/* The drag handle: swipe down anywhere on the sheet to close. */}
                <div
                  aria-hidden
                  className="mx-auto h-1.5 w-10 rounded-full bg-line-2"
                />
                <div className="mt-2 flex items-center justify-between">
                  <Drawer.Title className="text-[20px] font-extrabold tracking-[-0.01em]">
                    Add a plan
                  </Drawer.Title>
                  <Drawer.Close
                    aria-label="Close"
                    className="-mr-2 grid size-11 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"
                  >
                    <XIcon className="size-5" aria-hidden />
                  </Drawer.Close>
                </div>
              </div>
              <Drawer.Content className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
                <NewPlanForm
                  onSaved={(plan) => {
                    setOpen(false);
                    router.push(`/plans/view?id=${encodeURIComponent(plan.id)}`);
                  }}
                />
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.VirtualKeyboardProvider>
    </Drawer.Root>
  );
}
