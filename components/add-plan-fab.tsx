import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { PAGE_CONTAINER } from "@/components/layout/container";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Floating "Add a plan" pill on phones and tablets (the sidebar has one on
 * laptop and up). data-fab makes the layout reserve room for it.
 */
export function AddPlanFab() {
  return (
    <div
      data-fab
      className="pointer-events-none fixed inset-x-0 bottom-0 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      <div className={cn(PAGE_CONTAINER, "flex justify-end")}>
        <Link
          href="/plans/new"
          className={cn(
            buttonVariants(),
            "pointer-events-auto h-12 px-6 text-base shadow-lg",
          )}
        >
          <PlusIcon /> Add a plan
        </Link>
      </div>
    </div>
  );
}
