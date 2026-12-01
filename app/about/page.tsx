import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Why I built this — Stacked" };

/*
 * Every claim about the research is a placeholder for the author to fill in
 * from the paper. Don't replace these with invented findings or numbers.
 */
function Placeholder({ children }: { children: ReactNode }) {
  return (
    <mark className="rounded bg-amber-500/20 px-1 font-mono text-sm text-foreground">
      {children}
    </mark>
  );
}

export default function AboutPage() {
  return (
    <article className="space-y-8 py-2">
      <header className="space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          Why I built this
        </h1>
        <p className="leading-relaxed">
          <Placeholder>
            [INTRO — 2–3 sentences about your research on BNPL adoption among
            Gen Z]
          </Placeholder>
        </p>
      </header>

      <section aria-labelledby="key-findings" className="space-y-3">
        <h2 id="key-findings" className="text-lg font-semibold">
          Key findings
        </h2>
        <ul className="list-disc space-y-3 pl-5 leading-relaxed">
          <li>
            <Placeholder>[FINDING 1 — from paper, with source]</Placeholder>
          </li>
          <li>
            <Placeholder>[FINDING 2 — from paper, with source]</Placeholder>
          </li>
          <li>
            <Placeholder>[FINDING 3 — from paper, with source]</Placeholder>
          </li>
        </ul>
      </section>

      <section aria-labelledby="what-stacked-does" className="space-y-3">
        <h2 id="what-stacked-does" className="text-lg font-semibold">
          What Stacked does about it
        </h2>
        <p className="leading-relaxed">
          Buy Now, Pay Later debt is easy to lose track of because it&apos;s
          split across separate apps and never shows up in one place. Stacked
          puts every plan side by side: your total owed, a calendar of due
          dates, the weeks where payments stack up, and how much of your next
          paycheck is already spoken for.
        </p>
        <p className="leading-relaxed">
          Everything stays in your browser. There&apos;s no account and no
          server, and your financial data never leaves your device.
        </p>
      </section>

      <section aria-labelledby="paper" className="space-y-3">
        <h2 id="paper" className="text-lg font-semibold">
          Read the paper
        </h2>
        <a
          href="/bnpl-paper.pdf"
          className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
        >
          <Placeholder>[PAPER TITLE]</Placeholder>
          <span className="ml-1">(PDF)</span>
        </a>
      </section>

      <Link
        href="/"
        className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        ← Back to Stacked
      </Link>
    </article>
  );
}
