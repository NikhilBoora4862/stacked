import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PlanNotFound() {
  return (
    <div className="surface flex flex-col items-center px-6 py-12 text-center">
      <h2 className="text-[17px] font-bold">Plan not found</h2>
      <p className="mt-1.5 text-sm text-muted">
        It may have been deleted.
      </p>
      <Link
        href="/plans"
        className={cn(
          buttonVariants({ variant: "outline" }),
          "mt-5 h-11 lg:h-[38px]",
        )}
      >
        Back to your plans
      </Link>
    </div>
  );
}
