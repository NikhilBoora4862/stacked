import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function EmptyState() {
  return (
    <div className="flex flex-col items-center px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">See everything you owe</h1>
      <p className="mt-2 max-w-xs text-sm text-muted-foreground">
        Add your Afterpay, Klarna, Affirm, or other Buy Now, Pay Later plans to
        see your total, what&apos;s due soon, and which weeks stack up.
      </p>
      <Link
        href="/plans/new"
        className={cn(buttonVariants(), "mt-6 h-11 px-5 text-base")}
      >
        <PlusIcon /> Add your first plan
      </Link>
      <p className="mt-4 text-xs text-muted-foreground">
        Your data stays on this device.
      </p>
    </div>
  );
}
