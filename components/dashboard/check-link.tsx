import { CalculatorIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * "Can I afford it?": to /check, where a plan you haven't taken yet is tried
 * against your paychecks. From 1280px it's in the top bar beside Add plan.
 * Below that it's a button at the top of the dashboard (`variant="body"`):
 * phones and tablets have no top bar, and from 1024px to 1280px the bar is
 * already full with the sample-data pill and would wrap.
 */
export function CheckLink({ variant }: { variant: "toolbar" | "body" }) {
  return (
    <Link
      href="/check"
      className={cn(
        buttonVariants({ variant: "outline" }),
        "gap-[7px]",
        variant === "toolbar"
          ? "hidden xl:inline-flex"
          : "mb-4 h-11 w-full md:w-auto md:self-end lg:h-[38px] xl:hidden",
      )}
    >
      <CalculatorIcon aria-hidden size={15} strokeWidth={1.8} />
      Can I afford it?
    </Link>
  );
}
