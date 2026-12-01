import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This page doesn't exist.",
};

export default function NotFound() {
  return (
    <div className="py-16 text-center lg:py-28">
      <h1 className="font-display text-4xl leading-tight md:text-5xl lg:text-6xl">
        Page not found
      </h1>
      <p className="mt-3 text-muted-foreground lg:text-lg">
        The link may be broken, or the page may have moved.
      </p>
      <div className="mt-8 flex justify-center gap-3">
        <Link
          href="/"
          className={cn(buttonVariants(), "h-12 px-6 text-base")}
        >
          Back to the dashboard
        </Link>
        {/* Tablet and up: room for a second way back in. */}
        <Link
          href="/plans"
          className={cn(
            buttonVariants({ variant: "outline" }),
            "hidden h-12 px-6 text-base md:inline-flex",
          )}
        >
          See your plans
        </Link>
      </div>
    </div>
  );
}
