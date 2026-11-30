import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PlanNotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-xl font-semibold">Plan not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        It may have been deleted.
      </p>
      <Link
        href="/plans"
        className={cn(buttonVariants({ variant: "outline" }), "mt-6 h-11 px-5")}
      >
        Back to your plans
      </Link>
    </div>
  );
}
