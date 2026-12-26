"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useLayoutEffect, useRef, useState } from "react";

/*
 * Next keeps the last three pages you've left in the document, hidden, with
 * everything in them as it was. That's what makes Back instant. It also means
 * that opening a page again doesn't start it again: an open dialog is still
 * open, and a half-typed form still half typed. And /plans/view?id=A and
 * ?id=B are one page to Next, so what was left on one plan shows up on the
 * next.
 *
 * So whatever holds a dialog, a sheet or a form gets a key from here. Opened
 * from a link or a button, it starts fresh. Back and Forward return to it as
 * it was left. Two keep what was typed on purpose: "Can I afford it?", and
 * the account pages, where starting over would mean a new recovery key.
 */

/**
 * `key` is new each time the page is opened. Call `finish` once what's on it
 * is saved or deleted: Back then starts it fresh too, instead of returning to
 * a form stuck on "Saved" or a plan that's gone.
 */
export function useVisit(): { key: string; finish: () => void } {
  const visit = useRouter().bfcacheId;
  const [round, setRound] = useState(0);
  const finished = useRef<string | null>(null);
  // Runs whenever the page is shown, not only the first time.
  useLayoutEffect(() => {
    if (finished.current !== visit) return;
    finished.current = null;
    setRound((n) => n + 1);
  }, [visit]);
  const finish = useCallback(() => {
    finished.current = visit;
  }, [visit]);
  return { key: `${visit}${round}`, finish };
}

/**
 * For a page about one record (?id=): which one, and a key that's new for
 * each record as well as each visit. `path` is the page's own. While the page
 * is hidden the address belongs to another one, so it keeps the id it had.
 */
export function useRecordVisit(path: string): {
  id: string | null;
  key: string;
  finish: () => void;
} {
  const { key, finish } = useVisit();
  const asked = useSearchParams().get("id");
  const [kept, setKept] = useState(asked);
  const id = usePathname() === path ? asked : kept;
  if (id !== kept) setKept(id);
  return { id, key: `${key} ${id}`, finish };
}
