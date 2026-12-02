"use client";

import { LockIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { PaycheckFlowCard } from "@/components/dashboard/paycheck-flow-card";
import { StatTiles } from "@/components/dashboard/stat-tiles";
import {
  CalendarIcon,
  PlansIcon,
  PlusIcon,
  WalletIcon,
} from "@/components/icons";
import { PAGE_CONTAINER } from "@/components/layout/container";
import { Button, buttonVariants } from "@/components/ui/button";
import { buildStatTiles } from "@/lib/dashboard";
import { demoItems } from "@/lib/demo";
import { enterDemo } from "@/lib/demo-mode";
import { cn } from "@/lib/utils";

export function Landing({ today }: { today: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sample = useMemo(() => demoItems(today), [today]);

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
   * Phone: headline, buttons, what Stacked shows, privacy and the story.
   * Tablet and up: a live preview of the dashboard (built from the same
   * sample data the button loads) sits between the buttons and the cards.
   */
  return (
    <div className={cn(PAGE_CONTAINER, "pt-8 pb-12 lg:pt-12 lg:pb-16")}>
      {/* Centred at a comfortable width on wide screens. */}
      <div className="mx-auto max-w-6xl">
        <h1 className="max-w-3xl text-[34px] leading-[1.1] font-extrabold tracking-[-0.02em] md:text-[46px]">
          All your Buy Now, Pay Later plans in one place.
        </h1>
        <p className="mt-3 max-w-xl text-base text-muted md:text-[17px]">
          See what you owe, when it&apos;s due, and how much of your next paycheck
          it takes.
        </p>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button size="lg" onClick={tryDemo} disabled={loading}>
            {loading ? "Loading sample data…" : "Try with sample data"}
          </Button>
          <Link
            href="/plans/new"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            <PlusIcon size={16} /> Add your own plans
          </Link>
        </div>
        {error && (
          <p role="alert" className="mt-3 max-w-sm text-sm font-medium text-red">
            {error}
          </p>
        )}

        <figure className="mt-10 hidden md:block">
          <figcaption className="mb-2 text-[13px] font-semibold text-muted">
            A preview with sample data
          </figcaption>
          {/* A picture of the dashboard, not a working copy: inert keeps its
              links and scrolling out of the tab order and away from clicks. */}
          <div
            inert
            className="flex flex-col gap-4 rounded-3xl border border-line bg-page p-4 select-none"
          >
            <StatTiles
              tiles={buildStatTiles(sample.items, today, sample.paySchedule)}
            />
            <PaycheckFlowCard
              items={sample.items}
              schedule={sample.paySchedule}
              today={today}
            />
          </div>
        </figure>

        <ul
          aria-label="What Stacked shows you"
          className="mt-8 grid gap-3 md:mt-6 md:grid-cols-3 md:gap-3.5"
        >
          {FEATURES.map(({ icon, chip, title, body }) => (
            <li key={title} className="surface flex gap-3.5 p-[18px] md:flex-col">
              <span
                aria-hidden
                className={cn(
                  "grid size-[34px] shrink-0 place-items-center rounded-lg",
                  chip,
                )}
              >
                {icon}
              </span>
              <span>
                <span className="block text-[15px] font-bold">{title}</span>
                <span className="mt-1 block text-sm leading-relaxed text-muted">
                  {body}
                </span>
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-3 grid gap-3 md:mt-3.5 md:grid-cols-2 md:gap-3.5">
          <p className="surface flex items-start gap-3 p-[18px] text-sm text-muted">
            <LockIcon
              aria-hidden
              className="mt-0.5 size-4 shrink-0 text-amber-text"
              strokeWidth={1.8}
            />
            <span>
              Your plans never leave this device. No account, no server. We only
              count anonymous page views.
            </span>
          </p>
          <div className="surface flex flex-col items-start justify-between gap-1 p-[18px]">
            <p className="text-sm text-muted">
              Stacked is the companion to a research paper on why Buy Now, Pay
              Later plans are so easy to lose track of.
            </p>
            <Link
              href="/about"
              className="relative after:absolute after:-inset-x-1 after:-inset-y-3 py-1 text-sm font-semibold text-amber-text underline underline-offset-4"
            >
              Why I built this
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

const FEATURES: {
  icon: ReactNode;
  chip: string;
  title: string;
  body: string;
}[] = [
  {
    icon: <PlansIcon size={18} strokeWidth={2} />,
    chip: "bg-surface-2 text-ink",
    title: "Everything you owe",
    body: "Afterpay, Klarna, Affirm, PayPal, Sezzle and Zip added up into one number.",
  },
  {
    icon: <CalendarIcon size={18} strokeWidth={2} />,
    chip: "bg-amber-bg text-amber-text",
    title: "Busy weeks, ahead of time",
    body: "A calendar of every due date, with the weeks where payments stack up marked.",
  },
  {
    icon: <WalletIcon size={18} strokeWidth={2} />,
    chip: "bg-green-bg text-green",
    title: "Your next paycheck",
    body: "How much of each check is already planned for, and how much is still yours.",
  },
];
