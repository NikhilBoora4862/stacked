import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { FeedbackLink } from "@/components/feedback-link";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { TextSection } from "@/components/text-section";
import { Signature } from "@/components/ui/signature";
import { RELEASE_URL, REPO_URL } from "@/lib/site";
import { canonical } from "@/lib/site-pages";
import { cn } from "@/lib/utils";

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

const TEXT_LINK =
  "link-draw link-draw-rest font-semibold text-ink hover:text-amber-text";
/** A link on its own line, 44px tall to the touch. */
const ROW_LINK = "link-draw-host inline-flex min-h-11 items-center pointer-fine:min-h-8";
const SOURCE_LINK =
  "text-amber-text underline decoration-amber-text/40 underline-offset-4 hover:decoration-current";

/** One thing Stacked does: its name, then the author's paragraph about it. */
function Feature({ name, children }: { name: string; children: ReactNode }) {
  return (
    <li className="py-4 first:pt-1 last:pb-0">
      <h3 className="font-semibold">{name}</h3>
      <p className="mt-1">{children}</p>
    </li>
  );
}

export default function AboutPage() {
  return (
    <>
      <PageHeader title="Why I built this" />
      <PageBody>
        {/* One column of text, 65ch wide. On a wide screen the findings sit
            beside it and stay in view; before that they follow the intro
            (grid placement; the DOM keeps the phone order). */}
        <article className="mx-auto grid max-w-5xl gap-x-16 gap-y-8 text-[15px] leading-relaxed xl:grid-cols-[minmax(0,65ch)_minmax(0,1fr)] xl:grid-rows-[auto_1fr]">
          <p className="max-w-[65ch]">
            I&apos;m a high school student in Lexington, South Carolina. I wrote
            a working paper on why Buy Now, Pay Later is so popular with young
            adults, and why so many of them fall behind on payments. My argument
            is that splitting a purchase into four small payments makes it feel
            cheaper than it is, and that several small plans running at once are
            easy to lose track of.
          </p>

          <section
            aria-labelledby="key-findings"
            className="surface max-w-[65ch] space-y-3 self-start p-5 lg:p-[22px] xl:sticky xl:top-10 xl:col-start-2 xl:row-span-2 xl:row-start-1"
          >
            <h2 id="key-findings" className="text-[17px] font-bold">
              Key findings
            </h2>
            <ul className="list-disc space-y-3 pl-5 marker:text-muted">
              <li>
                22% of U.S. adults aged 18 to 29 used BNPL in the past year,
                compared with 9% of adults 60 and older.
              </li>
              <li>
                32% of BNPL users aged 18 to 29 paid late at least once in the
                past year, compared with 26% of all BNPL users.
              </li>
              <li>
                11% of all BNPL users had a BNPL payment trigger an overdraft or
                non-sufficient-funds fee.
              </li>
            </ul>
            {/* All three findings come from the same report: cite it once. */}
            <p className="border-t border-line pt-3 text-sm text-muted">
              Source for all three:{" "}
              <a
                href={FED_REPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={SOURCE_LINK}
              >
                {FED_REPORT_TITLE}
              </a>
            </p>
          </section>

          <div className="max-w-[65ch] space-y-8">
            <TextSection id="what-stacked-does" title="What Stacked does about it">
              <p>
                Section 6.3 of my paper proposes an aggregate view: one place
                that shows the total owed across every active plan, because each
                payment is small enough that people don&apos;t add overlapping
                plans together. No single provider can see the plans you have
                with the others, so Stacked lets you enter them yourself and
                shows the total, the weeks where payments pile up, and how much
                of your next paycheck is already spoken for.
              </p>
              <p>
                The paper also argues that a split price feels smaller than it
                is. So before you take a new plan,{" "}
                <Link href="/check" className={TEXT_LINK}>
                  Can I afford it?
                </Link>{" "}
                shows what it would leave from your next two paychecks, week by
                week, before anything is saved.
              </p>
            </TextSection>

            <TextSection id="more" title="What else it does">
              <ul className="divide-y divide-line">
                <Feature name="Calendar reminders">
                  Payments are easy to forget when each one lives in a different
                  app, so Add to calendar puts every unpaid payment in the
                  calendar you already use, with a reminder the day before. The
                  file is made on your device.
                </Feature>
                <Feature name="Works offline">
                  You can add Stacked to your home screen, and it opens without a
                  connection: your plans are already on your phone, so it only
                  keeps a copy of its own pages.
                </Feature>
                <Feature name="Subscriptions and free trials">
                  It also keeps a list of the subscriptions you type in, with
                  what they cost each month. A free trial counts down to its last
                  day, and once it&apos;s over Stacked asks whether you
                  cancelled, so a trial doesn&apos;t quietly become a bill. That
                  part isn&apos;t from the paper.
                </Feature>
                <Feature name="Bank and card statements">
                  <Link href="/import" className={TEXT_LINK}>
                    Import a statement
                  </Link>{" "}
                  reads a CSV file from your bank or card and finds
                  subscriptions you aren&apos;t tracking, price increases,
                  trials that turned into charges, duplicate charges and fees.
                  The file is read in your browser and never uploaded. That part
                  isn&apos;t from the paper either.
                </Feature>
                <Feature name="Loans and bills">
                  Buy Now, Pay Later comes out of the same paycheck as everything
                  else, so{" "}
                  <Link href="/loans" className={TEXT_LINK}>
                    Loans
                  </Link>{" "}
                  has room for a mortgage, a car or student loan, a credit card
                  and regular bills. It works out when each is paid off, what
                  paying extra would change, and which to pay first. These are
                  estimates for fixed rates, and your plans stay the main part.
                </Feature>
              </ul>
            </TextSection>

            <TextSection id="privacy" title="Your data">
              <p>
                Everything you add is stored in your browser. You don&apos;t
                need an account, and without one your financial data never
                leaves your device.
              </p>
              <p>
                An account is optional, for keeping more than one device the
                same. My server stores your email. Your plans, payments,
                subscriptions, loans, bills and pay info are encrypted on your
                device before they&apos;re sent, so I can&apos;t read them. What
                I can see is how many records there are, what kind each is, and
                when it changed. Statements you import never sync.
              </p>
              <p>
                <Link href="/privacy" className={TEXT_LINK}>
                  The privacy page
                </Link>{" "}
                has the details.
              </p>
            </TextSection>

            <TextSection id="paper" title="Read the paper">
              <a
                href="/bnpl-paper.pdf"
                className={cn(
                  "inline-flex min-h-11 items-center font-semibold",
                  SOURCE_LINK,
                )}
              >
                {PAPER_TITLE} (PDF)
              </a>
            </TextSection>

            <TextSection id="code" title="See the code">
              <ul>
                <li>
                  <a href={REPO_URL} className={ROW_LINK}>
                    <span className={TEXT_LINK}>Stacked on GitHub</span>
                  </a>
                </li>
                <li>
                  <a href={RELEASE_URL} className={ROW_LINK}>
                    <span className={TEXT_LINK}>Version 1.0 release</span>
                  </a>
                </li>
              </ul>
            </TextSection>

            <div className="border-t border-line pt-6 text-sm text-muted">
              <Signature className="w-48 text-ink" />
              <p className="mt-3">
                Built with Claude Code. The paper was written with AI
                assistance, disclosed in the paper itself.
              </p>
              <div className="mt-2 flex flex-wrap gap-x-6">
                <FeedbackLink />
                <Link
                  href="/"
                  className="link-draw-host inline-flex min-h-11 items-center font-semibold text-amber-text"
                >
                  <span className="link-draw link-draw-rest">Back to Stacked</span>
                </Link>
              </div>
            </div>
          </div>
        </article>
      </PageBody>
    </>
  );
}
