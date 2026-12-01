import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PlanNotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="font-display text-4xl leading-tight">Plan not found</h1>
      <p className="mt-3 text-muted-foreground">
        It may have been deleted.
      </p>
      <Link
        href="/plans"
        className={cn(buttonVariants({ variant: "outline" }), "mt-8 h-12 px-6 text-base")}
      >
        Back to your plans
      </Link>
    </div>
  );
}
