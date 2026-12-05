"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PaycheckFlowCard } from "@/components/dashboard/paycheck-flow-card";
import { StatTiles } from "@/components/dashboard/stat-tiles";
import { PlusIcon } from "@/components/icons";
import { PAGE_CONTAINER } from "@/components/layout/container";
import { Button, buttonVariants } from "@/components/ui/button";
import { buildStatTiles } from "@/lib/dashboard";
import { Magnetic } from "./magnetic";
import { demoItems } from "@/lib/demo";
import { enterDemo } from "@/lib/demo-mode";
import { DEMO_FAILED } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { LANDING_HEADLINE } from "@/lib/site";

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
      setError(DEMO_FAILED);
      setLoading(false);
    }
  }

  /*
   * Phone: headline, buttons, what Stacked shows, then one line on privacy
   * and the story. Tablet and up: a live preview of the dashboard (built from
   * the same sample data the button loads) sits between the buttons and the
   * text below it.
   */
  return (
    <div className={cn(PAGE_CONTAINER, "pt-8 pb-12 lg:pt-12 lg:pb-16")}>
      {/* Centred at a comfortable width on wide screens. */}
      <div className="mx-auto max-w-6xl">
        <h1 className="max-w-3xl text-[34px] leading-[1.1] font-extrabold tracking-[-0.02em] md:text-[46px]">
          {LANDING_HEADLINE}
        </h1>
        <p className="mt-3 max-w-xl text-base text-muted md:text-[17px]">
          See what you owe, when it&apos;s due, and how much of your next paycheck
          it takes.
        </p>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Magnetic>
            <Button
              size="lg"
              className={LANDING_CTA}
              onClick={tryDemo}
              disabled={loading}
            >
              {loading ? "Loading sample data…" : "Try with sample data"}
            </Button>
          </Magnetic>
          <Link
            href="/plans/new"
            className={cn(
              buttonVariants({ variant: "outline", size: "lg" }),
              LANDING_CTA,
            )}
          >
            <PlusIcon size={18} /> Add your own plans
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
            className="flex flex-col gap-4 rounded-2xl border border-line bg-surface-warm p-2 select-none"
          >
            <StatTiles
              tiles={buildStatTiles(sample.items, today, sample.paySchedule)}
              animate={false}
            />
            <PaycheckFlowCard
              items={sample.items}
              schedule={sample.paySchedule}
              today={today}
            />
          </div>
        </figure>

        <div
          aria-label="What Stacked shows you"
          role="group"
          className="mt-8 grid gap-4 md:mt-10 md:grid-cols-3 md:gap-8"
        >
          {FEATURES.map(({ title, body }) => (
            <p key={title} className="text-[15px] leading-relaxed text-muted">
              <strong className="font-bold text-ink">{title}.</strong> {body}
            </p>
          ))}
        </div>

        <p className="mt-8 border-t border-line pt-5 text-sm leading-relaxed text-muted md:mt-10">
          Your plans never leave this device. You don&apos;t need an account,
          and nothing is sent to a server. We only count anonymous page views.
          Stacked is the companion to a research paper on why Buy Now, Pay Later
          plans are so easy to lose track of.{" "}
          <Link
            href="/about"
            className="link-draw link-draw-rest font-semibold whitespace-nowrap text-amber-text after:absolute after:-inset-x-1 after:-inset-y-3.5"
          >
            Why I built this
          </Link>
        </p>
      </div>
    </div>
  );
}

/** The landing page's two calls to action: larger than buttons elsewhere. */
const LANDING_CTA = "h-[54px] gap-2 px-7 text-base md:text-[17px]";

const FEATURES: { title: string; body: string }[] = [
  {
    title: "Everything you owe",
    body: "Afterpay, Klarna, Affirm, PayPal, Sezzle and Zip added up into one number.",
  },
  {
    title: "Busy weeks, ahead of time",
    body: "A calendar of every due date, with the weeks where payments stack up marked.",
  },
  {
    title: "Your next paycheck",
    body: "How much of each check is already planned for, and how much is still yours.",
  },
];
