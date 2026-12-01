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
    <div className="py-16 text-center">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The link may be broken, or the page may have moved.
      </p>
      <Link
        href="/"
        className={cn(buttonVariants(), "mt-6 h-11 px-5 text-base")}
      >
        Back to the dashboard
      </Link>
    </div>
  );
}
