import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Floating "Add plan" button. data-fab makes the layout reserve room for it. */
export function AddPlanFab() {
  return (
    <div
      data-fab
      className="pointer-events-none fixed inset-x-0 bottom-0 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex max-w-md justify-end px-4">
        <Link
          href="/plans/new"
          className={cn(
            buttonVariants(),
            "pointer-events-auto h-12 rounded-full px-5 text-base shadow-lg",
          )}
        >
          <PlusIcon /> Add plan
        </Link>
      </div>
    </div>
  );
}
