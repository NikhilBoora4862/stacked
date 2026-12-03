"use client";

import { Toast } from "@base-ui/react/toast";
import { XIcon } from "lucide-react";
import { useEffect } from "react";
import { isTypingTarget, isUndoShortcut } from "@/lib/keyboard";
import { SAVE_FAILED } from "@/lib/messages";

/** One app-wide toast queue, so any component (or helper) can show one. */
export const toastManager = Toast.createToastManager();

export const UNDO_TIMEOUT_MS = 5000;

/** A short confirmation with no action. */
export function showToast(title: string) {
  toastManager.add({ title, timeout: 3000 });
}

/**
 * `title` with an Undo button for 5 seconds (paused while hovered or
 * focused; Ctrl/Cmd+Z also works while it's showing). `undo` puts the
 * change back.
 */
export function showUndoToast(title: string, undo: () => Promise<unknown>) {
  const id = toastManager.add({
    title,
    timeout: UNDO_TIMEOUT_MS,
    actionProps: {
      children: "Undo",
      onClick: () => {
        toastManager.close(id);
        undo().then(
          () => showToast("Undone"),
          () => toastManager.add({ title: SAVE_FAILED, priority: "high" }),
        );
      },
    },
  });
}

/**
 * Where toasts appear. Phones and tablets: above the bottom nav, left of the
 * + button. Laptop and up: bottom right. F6 moves focus into the toasts
 * (Base UI), so Undo is reachable from the keyboard too.
 */
export function Toaster() {
  return (
    <Toast.Provider toastManager={toastManager} limit={3}>
      <Toast.Portal>
        <Toast.Viewport className="fixed right-[calc(max(20px,50%-204px)+72px)] bottom-[calc(max(24px,env(safe-area-inset-bottom))+94px)] left-[max(20px,50%-204px)] z-50 lg:right-6 lg:bottom-6 lg:left-auto lg:w-[360px]">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

/**
 * Up to three at once, newest at the bottom: each new one pushes the older
 * ones up (by their measured heights, --toast-offset-y), and every one stays
 * whole, with its own Undo.
 */
function ToastList() {
  const { toasts } = Toast.useToastManager();

  // Ctrl/Cmd+Z runs the newest Undo that's still showing (not while typing,
  // where it's the field's own undo).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isUndoShortcut(e) || isTypingTarget(e.target as HTMLElement)) return;
      const undoable = toasts.find(
        (t) => t.actionProps?.onClick && t.transitionStatus !== "ending",
      );
      if (!undoable) return;
      e.preventDefault();
      undoable.actionProps?.onClick?.(
        e as unknown as React.MouseEvent<HTMLButtonElement>,
      );
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toasts]);

  return toasts.map((toast) => (
    <Toast.Root
      key={toast.id}
      toast={toast}
      className="absolute inset-x-0 bottom-0 z-[calc(100-var(--toast-index))] flex items-center rounded-xl border border-hero-border bg-hero text-hero-ink shadow-[0_10px_30px_-12px_rgba(22,24,29,0.45)] [transform:translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)-var(--toast-offset-y)-var(--toast-index)*8px))] transition-[transform,opacity] duration-(--motion-base) ease-motion select-none data-limited:opacity-0 data-starting-style:opacity-0 data-starting-style:[transform:translateY(16px)] data-ending-style:opacity-0 data-ending-style:[transform:translateY(16px)] data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+110%))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hero-amber"
    >
      <Toast.Content className="flex min-w-0 flex-1 items-center gap-2 py-2 pr-2 pl-4">
        <Toast.Title className="min-w-0 flex-1 text-sm font-semibold" />
        {toast.actionProps && (
          <Toast.Action className="press h-10 shrink-0 rounded-lg px-3 text-sm font-bold text-hero-amber hover:bg-hero-chip focus-visible:outline-2 focus-visible:outline-hero-amber" />
        )}
        <Toast.Close
          aria-label="Dismiss"
          className="press grid size-10 shrink-0 place-items-center rounded-lg text-hero-muted hover:bg-hero-chip hover:text-hero-ink focus-visible:outline-2 focus-visible:outline-hero-amber"
        >
          <XIcon className="size-4" strokeWidth={2} aria-hidden />
        </Toast.Close>
      </Toast.Content>
    </Toast.Root>
  ));
}
