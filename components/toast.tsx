"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { SAVE_FAILED } from "@/lib/messages";
import { useIdleOrNow } from "./lazy";

/*
 * Toasts, app-wide: any component (or helper) can show one. The viewport
 * and Base UI's toast code (toast-viewport.tsx) load when the browser is
 * idle, or with the first toast; what's asked for before then waits in
 * `queue` and runs the moment it's there.
 */

type Manager = {
  add: (toast: {
    title: string;
    timeout?: number;
    priority?: "low" | "high";
    actionProps?: { children: string; onClick: () => void };
  }) => string;
  close: (id: string) => void;
};
type Op = (manager: Manager) => void;

let sink: ((op: Op) => void) | null = null;
const queue: Op[] = [];
let wanted = false;
const listeners = new Set<() => void>();

function run(op: Op) {
  if (sink) return sink(op);
  queue.push(op);
  if (!wanted) {
    wanted = true;
    listeners.forEach((l) => l());
  }
}

/** Called once by the viewport when it mounts. */
export function attachToasts(next: (op: Op) => void) {
  sink = next;
  queue.splice(0).forEach(next);
  return () => {
    if (sink === next) sink = null;
  };
}

export const UNDO_TIMEOUT_MS = 5000;
/** The Undo button's label: Ctrl/Cmd+Z presses only buttons with it. */
export const UNDO_LABEL = "Undo";

/** A short confirmation with no action. */
export function showToast(title: string) {
  run((m) => m.add({ title, timeout: 3000 }));
}

/**
 * `title` with an Undo button for 5 seconds (paused while hovered or
 * focused; Ctrl/Cmd+Z also works while it's showing). `undo` puts the
 * change back.
 */
export function showUndoToast(title: string, undo: () => Promise<unknown>) {
  run((m) => {
    const id = m.add({
      title,
      timeout: UNDO_TIMEOUT_MS,
      actionProps: {
        children: UNDO_LABEL,
        onClick: () => {
          m.close(id);
          undo().then(
            () => showToast("Undone"),
            () => m.add({ title: SAVE_FAILED, priority: "high" }),
          );
        },
      },
    });
  });
}

/**
 * `title` with one action button, shown until it's pressed or dismissed (no
 * timeout, and no keyboard shortcut presses it). The "Update available"
 * toast uses it.
 */
export function showActionToast(
  title: string,
  action: string,
  onAction: () => void,
) {
  run((m) => {
    const id = m.add({
      title,
      timeout: 0,
      actionProps: {
        children: action,
        onClick: () => {
          m.close(id);
          onAction();
        },
      },
    });
  });
}

const ToastViewport = dynamic(() => import("./toast-viewport"), { ssr: false });

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Where toasts appear (see toast-viewport.tsx). */
export function Toaster() {
  const asked = useSyncExternalStore(subscribe, () => wanted, () => false);
  return useIdleOrNow(asked) ? <ToastViewport /> : null;
}
