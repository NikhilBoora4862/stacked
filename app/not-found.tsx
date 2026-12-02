import type { Metadata } from "next";
import Link from "next/link";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This page doesn't exist.",
};

export default function NotFound() {
  return (
    <>
    <PageHeader title="Page not found" />
    <PageBody>
    <div className="surface max-w-xl p-6">
      <h2 className="text-[17px] font-bold">We couldn&apos;t find that page</h2>
      <p className="mt-1 text-sm text-muted">
        The link may be broken, or the page may have moved.
      </p>
      <div className="mt-5 flex gap-2">
        <Link href="/" className={cn(buttonVariants(), "h-11 lg:h-[38px]")}>
          Back to the dashboard
        </Link>
        {/* Tablet and up: room for a second way back in. */}
        <Link
          href="/plans"
          className={cn(
            buttonVariants({ variant: "outline" }),
            "hidden h-11 md:inline-flex lg:h-[38px]",
          )}
        >
          See your plans
        </Link>
      </div>
    </div>
    </PageBody>
    </>
  );
}
