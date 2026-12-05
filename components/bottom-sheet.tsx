"use client";

import { Drawer } from "@base-ui/react/drawer";
import { XIcon } from "lucide-react";
import type { ReactNode, RefObject } from "react";

/**
 * A bottom sheet: a drag handle, swipe down (or Esc, or the close button)
 * to close. Full width on phones; from tablets up it's a 560px column
 * rising from the bottom edge, so a form doesn't stretch across a laptop.
 * It follows the finger while swiping and otherwise moves on the shared
 * motion curve. `trigger` (optional) is a Drawer.Trigger's
 * props for a button that opens it; otherwise open it with `open`, and pass
 * `returnFocus` for where focus goes when it closes.
 */
export function BottomSheet({
  open,
  onOpenChange,
  title,
  trigger,
  returnFocus,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  trigger?: { className: string; "aria-label": string; children: ReactNode };
  returnFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} swipeDirection="down">
      {trigger && <Drawer.Trigger {...trigger} />}
      <Drawer.VirtualKeyboardProvider>
        <Drawer.Portal>
          <Drawer.Backdrop className="fixed inset-0 z-50 min-h-dvh bg-scrim opacity-[calc(1-var(--drawer-swipe-progress))] transition-opacity duration-(--motion-base) ease-motion data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:duration-0" />
          <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
            <Drawer.Popup
              finalFocus={returnFocus}
              className="flex max-h-[92dvh] w-full flex-col rounded-t-2xl border-t border-line md:max-w-[560px] md:border-x bg-background text-ink shadow-sheet outline-none [transform:translateY(var(--drawer-swipe-movement-y))] transition-transform duration-(--motion-base) ease-motion data-ending-style:[transform:translateY(100%)] data-starting-style:[transform:translateY(100%)] data-swiping:duration-0 data-swiping:select-none">
              <div className="relative shrink-0 px-5 pt-3 pb-2 touch-none select-none">
                {/* The drag handle: swipe down anywhere on the sheet to close. */}
                <div
                  aria-hidden
                  className="mx-auto h-1.5 w-10 rounded-full bg-line-2"
                />
                <div className="mt-2 flex items-center justify-between">
                  <Drawer.Title className="text-[20px] font-extrabold tracking-[-0.01em]">
                    {title}
                  </Drawer.Title>
                  <Drawer.Close
                    aria-label="Close"
                    className="press -mr-2 grid size-11 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"
                  >
                    <XIcon className="size-5" aria-hidden />
                  </Drawer.Close>
                </div>
              </div>
              <Drawer.Content className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
                {children}
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.VirtualKeyboardProvider>
    </Drawer.Root>
  );
}
