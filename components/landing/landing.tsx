"use client";

import {
  CalendarDaysIcon,
  LayersIcon,
  LockIcon,
  PlusIcon,
  SparklesIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PAGE_CONTAINER } from "@/components/layout/container";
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

  /*
   * Phone: one centered column (headline, buttons, what Stacked shows,
   * privacy note, about link).
   * Tablet: the same hero, then what Stacked shows as three cards, then the
   * privacy note and the story side by side. 1280px and up: a two-column
   * hero with the three cards stacked beside it (at 1024–1279 the space
   * beside the sidebar is too narrow for two columns, so it stays as tablet).
   */
  return (
    <div className={cn(PAGE_CONTAINER, "pt-10 pb-12 lg:pt-16 lg:pb-20")}>
      <div className="xl:grid xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] xl:items-center xl:gap-16">
        <div className="flex flex-col items-center text-center xl:items-start xl:text-left">
          <h1 className="px-2 font-bold text-5xl leading-[1.05] md:max-w-2xl md:text-6xl lg:text-7xl xl:px-0">
            All your Buy Now, Pay Later plans in one place.
          </h1>
          <p className="mt-4 max-w-sm px-2 text-lg text-muted-foreground md:max-w-xl lg:mt-6 lg:text-xl xl:px-0">
            See what you owe, when it&apos;s due, and how much of your next
            paycheck it takes.
          </p>

          <div className="mt-8 flex w-full max-w-sm flex-col gap-3 md:w-auto md:max-w-none md:flex-row md:flex-wrap md:justify-center xl:justify-start">
            <Button
              className="h-12 text-base md:px-6"
              onClick={tryDemo}
              disabled={loading}
            >
              <SparklesIcon />{" "}
              {loading ? "Loading sample data…" : "Try with sample data"}
            </Button>
            <Link
              href="/plans/new"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "h-12 text-base md:px-6",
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
        </div>

        <ul
          aria-label="What Stacked shows you"
          className="mx-auto mt-10 grid max-w-sm gap-3 md:mx-0 md:mt-12 md:max-w-none md:grid-cols-3 md:gap-4 xl:mt-0 xl:grid-cols-1"
        >
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <li
              key={title}
              className="surface flex gap-4 p-4 md:flex-col md:p-5 xl:flex-row"
            >
              <span
                aria-hidden
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2"
              >
                <Icon className="size-5 text-amber-text" />
              </span>
              <span>
                <span className="block font-bold text-xl leading-tight md:text-2xl">
                  {title}
                </span>
                <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">
                  {body}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-6 flex flex-col items-center gap-6 md:mt-4 md:grid md:grid-cols-2 md:items-stretch md:gap-4 xl:mt-16">
        <div className="surface flex w-full max-w-sm flex-col justify-center p-4 md:max-w-none md:p-5">
          <p className="flex items-start gap-3 text-left text-sm text-muted-foreground">
            <LockIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-text" />
            <span>
              Your plans never leave this device. No account, no server. We
              only count anonymous page views.
            </span>
          </p>
        </div>

        <div className="md:surface md:flex md:flex-col md:items-start md:justify-between md:gap-2 md:p-5">
          <p className="hidden text-sm text-muted-foreground md:block">
            Stacked is the companion to a research paper on why Buy Now, Pay
            Later plans are so easy to lose track of.
          </p>
          <Link
            href="/about"
            className="py-2 text-sm font-medium text-amber-text underline underline-offset-4"
          >
            Why I built this
          </Link>
        </div>
      </div>
    </div>
  );
}

const FEATURES = [
  {
    icon: LayersIcon,
    title: "Everything you owe",
    body: "Afterpay, Klarna, Affirm, PayPal, Sezzle and Zip added up into one number.",
  },
  {
    icon: CalendarDaysIcon,
    title: "Busy weeks, ahead of time",
    body: "A calendar of every due date, with the weeks where payments stack up marked.",
  },
  {
    icon: WalletIcon,
    title: "Your next paycheck",
    body: "How much of each check is already planned for, and how much is still yours.",
  },
];
