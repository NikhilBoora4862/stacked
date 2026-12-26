"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isBareKey, isPaletteShortcut, isTypingTarget } from "@/lib/keyboard";
import { useIdleOrNow } from "./lazy";
import { navigateWithTransition } from "./page-transitions";

// The dialogs themselves (Base UI Dialog, the palette's search and results)
// load when the browser is idle, or on the first shortcut.
const PaletteDialogs = dynamic(() => import("./command-palette-dialogs"), {
  ssr: false,
});

/**
 * True while some other dialog (a confirm, a sheet) has the page. One left
 * open on a page you've left is still in the document, but not on screen.
 */
function anotherDialogOpen(): boolean {
  return [
    ...document.querySelectorAll("[role=dialog][data-open], [role=alertdialog][data-open]"),
  ].some((dialog) => dialog.getClientRects().length > 0);
}

/**
 * Keyboard shortcuts for the whole app, and the dialogs they open:
 * Cmd/Ctrl+K the command palette, N Add plan, ? the list of shortcuts.
 * N and ? never fire while typing in a field or with a dialog open.
 */
export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const load = useIdleOrNow(open || helpOpen);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (isPaletteShortcut(e)) {
        e.preventDefault();
        setHelpOpen(false);
        setOpen((o) => !o);
        return;
      }
      if (isTypingTarget(e.target as HTMLElement) || anotherDialogOpen()) return;
      if (isBareKey(e, "n")) {
        e.preventDefault();
        navigateWithTransition("/plans/new", router);
      } else if (isBareKey(e, "?")) {
        e.preventDefault();
        setHelpOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  if (!load) return null;
  return (
    <PaletteDialogs
      open={open}
      setOpen={setOpen}
      helpOpen={helpOpen}
      setHelpOpen={setHelpOpen}
    />
  );
}
