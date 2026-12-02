import Link from "next/link";
import { PlusIcon } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function EmptyState() {
  return (
    <div className="surface flex flex-col items-center px-6 py-12 text-center">
      <h2 className="text-[17px] font-bold">
        See everything you owe
      </h2>
      <p className="mt-1.5 max-w-xs text-sm text-muted">
        Add your Afterpay, Klarna, Affirm, or other Buy Now, Pay Later plans to
        see your total, what&apos;s due soon, and which weeks stack up.
      </p>
      <Link
        href="/plans/new"
        className={cn(buttonVariants(), "mt-5 h-11 lg:h-[38px]")}
      >
        <PlusIcon size={16} /> Add your first plan
      </Link>
      <p className="mt-3 text-[13px] text-muted">
        Your data stays on this device.
      </p>
    </div>
  );
}
