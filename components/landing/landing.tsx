"use client";

import { LockIcon, PlusIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { enterDemo } from "@/lib/demo-mode";
import { cn } from "@/lib/utils";

export function Landing({ today }: { today: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function tryDemo() {
    setLoading(true);
    setError(null);
    try {
      await enterDemo(today);
      // A full reload (not router.push) is deliberate: it drops live queries
      // bound to the old database. See lib/db.ts getDb().
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } catch {
      setError(
        "Couldn't load the sample data. Your browser may be blocking storage (private browsing?).",
      );
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-center px-2 py-12 text-center">
      <h1 className="text-3xl leading-tight font-semibold tracking-tight">
        All your Buy Now, Pay Later plans in one place
      </h1>
      <p className="mt-3 max-w-sm text-muted-foreground">
        See what you owe, when it&apos;s due, and how much of your next paycheck
        it takes.
      </p>

      <div className="mt-8 flex w-full max-w-xs flex-col gap-3">
        <Button className="h-12 text-base" onClick={tryDemo} disabled={loading}>
          <SparklesIcon />{" "}
          {loading ? "Loading sample data…" : "Try with sample data"}
        </Button>
        <Link
          href="/plans/new"
          className={cn(
            buttonVariants({ variant: "outline" }),
            "h-12 text-base",
          )}
        >
          <PlusIcon /> Add your own plans
        </Link>
      </div>
      {error && (
        <p role="alert" className="mt-3 max-w-xs text-sm text-destructive">
          {error}
        </p>
      )}

      <p className="mt-8 flex max-w-xs items-start gap-2 text-left text-sm text-muted-foreground">
        <LockIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        Your plans never leave this device. No account, no server. We only
        count anonymous page views.
      </p>

      <Link
        href="/about"
        className="mt-6 py-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        Why I built this <span aria-hidden>→</span>
      </Link>
    </div>
  );
}
