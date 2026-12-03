"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PlusIcon } from "@/components/icons";

/**
 * The round amber + on phones and tablets, floating above the bottom nav.
 * Hidden on the plan forms, where it would only lead back to itself.
 */
export function AddPlanButton() {
  const pathname = usePathname();
  if (pathname === "/plans/new" || pathname === "/plans/edit") return null;
  // In a labelled nav so it sits in a landmark, like the bottom nav.
  return (
    <nav aria-label="Quick add" className="lg:hidden">
      <Link
        href="/plans/new"
        aria-label="Add a plan"
        className="fixed right-[max(20px,calc(50%-204px))] bottom-[calc(max(24px,env(safe-area-inset-bottom))+88px)] z-30 grid size-[60px] place-items-center rounded-full bg-amber text-on-amber shadow-[0_8px_20px_-6px_rgba(180,83,9,0.55)] lg:hidden"
      >
        <PlusIcon size={26} />
      </Link>
    </nav>
  );
}
