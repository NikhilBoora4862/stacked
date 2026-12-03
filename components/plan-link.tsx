"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps, MouseEvent } from "react";
import { motionDuration } from "@/lib/motion";
import { morphName, shouldMorph } from "@/lib/view-transition";
import { pageShown, startPageTransition } from "./page-transitions";

/** How long the plan page gets to show its avatar before the morph gives up. */
const TARGET_TIMEOUT_MS = 1500;

/**
 * A link to a plan page. Where the View Transitions API exists (and motion
 * is allowed), the store avatar and the amount on the card or ring move
 * into place on the plan page: the parts marked data-morph inside the
 * nearest data-morph-scope (or the link) are named for the old snapshot,
 * and the plan page names its own with data-morph-target (globals.css),
 * while the rest of the page slides in as on any route change (forward).
 * Otherwise, or on a click that opens a new tab, it's a normal Link.
 */
export function PlanLink({ href, onClick, ...props }: ComponentProps<typeof Link> & { href: string }) {
  const router = useRouter();

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    const supported = typeof document.startViewTransition === "function";
    if (
      !shouldMorph({
        supported,
        reducedMotion: motionDuration("base") === 0,
        button: e.button,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        defaultPrevented: e.defaultPrevented,
      })
    ) {
      return;
    }
    e.preventDefault();

    const scope = e.currentTarget.closest("[data-morph-scope]") ?? e.currentTarget;
    const parts = [...scope.querySelectorAll<HTMLElement>("[data-morph]")];
    for (const el of parts) el.style.viewTransitionName = morphName(el.dataset.morph!);

    startPageTransition("forward", async () => {
      // The old snapshot is taken; the names now belong to the plan page.
      for (const el of parts) el.style.viewTransitionName = "";
      router.push(href);
      await Promise.all([planPageShown(), pageShown("/plans/view")]);
    });
  }

  // data-page-transition="manual": the shared click handler leaves it be.
  return (
    <Link
      href={href}
      onClick={handleClick}
      data-page-transition="manual"
      {...props}
    />
  );
}

/** Resolves once the plan page's avatar is in the document, or on timeout. */
function planPageShown(): Promise<void> {
  const found = () => document.querySelector('[data-morph-target="avatar"]');
  if (found()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      observer.disconnect();
      clearTimeout(timer);
      resolve();
    };
    const observer = new MutationObserver(() => {
      if (found()) done();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const timer = setTimeout(done, TARGET_TIMEOUT_MS);
  });
}
