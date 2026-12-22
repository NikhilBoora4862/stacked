import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { FeedbackLink } from "@/components/feedback-link";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { Signature } from "@/components/ui/signature";
import { formatDateWithYear } from "@/lib/format";
import { AUTHOR_NAME, PUBLISHED } from "@/lib/site";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Why I built this",
  description:
    "Why Stacked exists: research on Buy Now, Pay Later use among Gen Z and why split payments are easy to lose track of.",
  alternates: canonical("/about"),
};

/*
 * Wording on this page comes from the author's paper and is kept verbatim.
 * Don't reword the findings or add new claims or numbers.
 */
const FED_REPORT_URL =
  "https://www.federalreserve.gov/publications/2026-economic-well-being-of-us-households-in-2025-credit.htm";
const FED_REPORT_TITLE =
  "Federal Reserve, Economic Well-Being of U.S. Households in 2025 (May 2026)";

const PAPER_TITLE =
  "Decoupling Pain of Paying: Behavioral Biases, Mental Accounting, and Default Risks in Buy Now, Pay Later (BNPL) Adoption Among Gen Z Consumers";

function Finding({ children }: { children: ReactNode }) {
  return <li>{children}</li>;
}

export default function AboutPage() {
  return (
    <>
    <PageHeader title="Why I built this" />
    <PageBody>
    {/* Laptop and up: the story on the left, the findings in a sticky column
        on the right (grid placement; the DOM keeps the phone order). */}
    <article className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-2 lg:grid-rows-[auto_auto_auto_auto_1fr] lg:gap-x-12 xl:gap-x-16">
      <div className="space-y-4 lg:col-start-1">
        <p className="text-[15px] leading-relaxed">
          I&apos;m a high school student in Lexington, South Carolina. I wrote a
          working paper on why Buy Now, Pay Later is so popular with young
          adults, and why so many of them fall behind on payments. My argument
          is that splitting a purchase into four small payments makes it feel
          cheaper than it is, and that several small plans running at once are
          easy to lose track of.
        </p>
      </div>

      <section
        aria-labelledby="key-findings"
        className="surface space-y-3 self-start p-5 lg:sticky lg:top-10 lg:col-start-2 lg:row-span-5 lg:row-start-1 lg:p-[22px]"
      >
        <h2 id="key-findings" className="text-[17px] font-bold">
          Key findings
        </h2>
        <ul className="list-disc space-y-3 pl-5 text-[15px] leading-relaxed marker:text-muted">
          <Finding>
            22% of U.S. adults aged 18 to 29 used BNPL in the past year,
            compared with 9% of adults 60 and older.
          </Finding>
          <Finding>
            32% of BNPL users aged 18 to 29 paid late at least once in the past
            year, compared with 26% of all BNPL users.
          </Finding>
          <Finding>
            11% of all BNPL users had a BNPL payment trigger an overdraft or
            non-sufficient-funds fee.
          </Finding>
        </ul>
        {/* All three findings come from the same report: cite it once. */}
        <p className="border-t pt-3 text-sm text-muted">
          Source for all three:{" "}
          <a
            href={FED_REPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-amber-text underline decoration-amber-text/40 underline-offset-4 hover:decoration-current"
          >
            {FED_REPORT_TITLE}
          </a>
        </p>
      </section>

      <section
        aria-labelledby="what-stacked-does"
        className="space-y-3 lg:col-start-1"
      >
        <h2 id="what-stacked-does" className="text-[17px] font-bold">
          What Stacked does about it
        </h2>
        <p className="text-[15px] leading-relaxed">
          Section 6.3 of my paper proposes an aggregate view: one place that
          shows the total owed across every active plan, because each payment
          is small enough that people don&apos;t add overlapping plans
          together. No single provider can see the plans you have with the
          others, so Stacked lets you enter them yourself and shows the total,
          the weeks where payments pile up, and how much of your next paycheck
          is already spoken for.
        </p>
        <p className="text-[15px] leading-relaxed">
          The paper also argues that a split price feels smaller than it is.
          So before you take a new plan,{" "}
          <Link
            href="/check"
            className="link-draw link-draw-rest font-semibold text-ink hover:text-amber-text"
          >
            Can I afford it?
          </Link>{" "}
          shows what it would leave from your next two paychecks, week by
          week, before anything is saved.
        </p>
        <p className="text-[15px] leading-relaxed">
          Payments are easy to forget when each one lives in a different app,
          so Add to calendar puts every unpaid payment in the calendar you
          already use, with a reminder the day before. The file is made on
          your device.
        </p>
        <p className="text-[15px] leading-relaxed">
          You can add Stacked to your home screen, and it opens without a
          connection: your plans are already on your phone, so it only keeps
          a copy of its own pages.
        </p>
        <p className="text-[15px] leading-relaxed">
          It also keeps a list of the subscriptions you type in, with what
          they cost each month. A free trial counts down to its last day, and
          once it&apos;s over Stacked asks whether you cancelled, so a trial
          doesn&apos;t quietly become a bill. That part isn&apos;t from the
          paper.
        </p>
        <p className="text-[15px] leading-relaxed">
          If you don&apos;t remember them all,{" "}
          <Link
            href="/import"
            className="link-draw link-draw-rest font-semibold text-ink hover:text-amber-text"
          >
            Import a statement
          </Link>{" "}
          reads a CSV file from your bank or card and lists the subscriptions
          you aren&apos;t tracking, price rises, trials that turned into
          charges, duplicate charges, fees and Buy Now, Pay Later payments.
          The file is read in your browser and never uploaded. That part
          isn&apos;t from the paper either.
        </p>
        <p className="text-[15px] leading-relaxed">
          Everything stays in your browser. There&apos;s no account and no
          server, and your financial data never leaves your device.
        </p>
      </section>

      <section aria-labelledby="paper" className="space-y-3 lg:col-start-1">
        <h2 id="paper" className="text-[17px] font-bold">
          Read the paper
        </h2>
        <a
          href="/bnpl-paper.pdf"
          className="inline-flex min-h-11 items-center font-semibold text-amber-text underline decoration-amber-text/40 underline-offset-4 hover:decoration-current"
        >
          {PAPER_TITLE} (PDF)
        </a>
        <Signature className="mt-2 w-48 text-ink" />
        <p className="text-sm text-muted">
          Built by {AUTHOR_NAME}. Published{" "}
          <time dateTime={PUBLISHED}>{formatDateWithYear(PUBLISHED)}</time>.
        </p>
        <FeedbackLink />
      </section>

      <Link
        href="/"
        className="link-draw-host inline-flex min-h-11 items-center justify-self-start text-sm font-semibold text-amber-text lg:col-start-1"
      >
        <span className="link-draw link-draw-rest">Back to Stacked</span>
      </Link>

      <p className="text-sm text-muted lg:col-start-1">
        Built with Claude Code. The paper was written with AI assistance,
        disclosed in the paper itself.
      </p>
    </article>
    </PageBody>
    </>
  );
}
