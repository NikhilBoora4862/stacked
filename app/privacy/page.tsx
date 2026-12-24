import type { Metadata } from "next";
import Link from "next/link";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { TextSection } from "@/components/text-section";
import { FEEDBACK_URL, REPO_URL } from "@/lib/site";
import { canonical } from "@/lib/site-pages";

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "What Stacked keeps, where it's kept, and who can read it, with and without an account.",
  alternates: canonical("/privacy"),
};

/*
 * Every sentence here is a promise. Change what's stored, sent or loaded, and
 * this page changes in the same commit: supabase/migrations (what the server
 * holds), lib/crypto.ts and lib/sync-remote.ts (what's encrypted and what's
 * sent), components/analytics.tsx (what's counted).
 */

const TEXT_LINK =
  "font-semibold text-amber-text underline decoration-amber-text/40 underline-offset-4 hover:decoration-current";
const LIST = "list-disc space-y-2 pl-5 marker:text-muted";

export default function PrivacyPage() {
  return (
    <>
      <PageHeader title="Privacy" />
      <PageBody>
        <article className="mx-auto max-w-[65ch] space-y-8 text-[15px] leading-relaxed">
          <section aria-labelledby="short" className="surface space-y-3 p-5 lg:p-[22px]">
            <h2 id="short" className="text-[17px] font-bold">
              The short version
            </h2>
            <ul className={LIST}>
              <li>You don&apos;t need an account. Without one, what you type in stays in your browser.</li>
              <li>
                If you make an account and turn on sync, your data is encrypted on your device before
                it&apos;s sent. I store it, but I can&apos;t read it.
              </li>
              <li>
                My server does know your email, how many records of each kind you have, and when they
                change.
              </li>
              <li>There are no ads, and I don&apos;t sell anything about you.</li>
            </ul>
          </section>

          <TextSection id="no-account" title="Without an account">
            <p>
              Your plans, payments, subscriptions, loans, bills, pay info and imported statements are
              kept by your browser, on your device. None of it is sent to me or to anyone else.
            </p>
            <p>
              Clearing your browser&apos;s data for this site deletes it, and I can&apos;t get it
              back. You can{" "}
              <Link href="/data" className={TEXT_LINK}>
                export a backup
              </Link>{" "}
              whenever you like.
            </p>
          </TextSection>

          <TextSection id="account" title="If you make an account">
            <p>The server keeps:</p>
            <ul className={LIST}>
              <li>your email address, and when you made the account and signed in</li>
              <li>your password in a scrambled form that can&apos;t be turned back, if you set one</li>
              <li>
                your name, picture link and account number from Google, if you sign in with Google:
                Google sends them, and Stacked doesn&apos;t use them
              </li>
              <li>
                for each device you&apos;re signed in on, its internet address (IP) and what kind of
                browser it is
              </li>
            </ul>
            <p>I use your email to sign you in and for the messages that go with that. Nothing else.</p>
          </TextSection>

          <TextSection id="sync" title="If you turn on sync">
            <p>
              Your plans, payments, subscriptions, loans, bills and pay info are encrypted on your
              device, and only the encrypted copy is sent. It takes your passphrase or your recovery
              key to open it, and neither ever leaves your device. I don&apos;t have them, so I
              can&apos;t read your data, reset your passphrase or recover it for you. If you lose
              both, the synced copy can&apos;t be opened by anyone. What&apos;s on your devices
              isn&apos;t affected.
            </p>
            <p>This much isn&apos;t encrypted, because the server needs it to sync:</p>
            <ul className={LIST}>
              <li>how many records you have, and what kind each is, such as a plan or a payment</li>
              <li>when each was last changed, and whether it was deleted</li>
              <li>roughly how big each one is</li>
            </ul>
            <p>
              So the server can tell that you have six plans and changed one last night. It
              can&apos;t tell which store, how much, or when it&apos;s due.
            </p>
            <p>
              Statements you import never sync. The transactions in them stay on the device you
              imported them on.
            </p>
          </TextSection>

          <TextSection id="limits" title="What encryption doesn't do">
            <p>
              It protects the copy on the server. It doesn&apos;t protect your device: anyone who can
              open your browser there can open Stacked and see your data, with or without an account.
            </p>
            <p>
              And like any website, Stacked sends your browser its code each time it updates. Trusting
              the encryption means trusting that code.{" "}
              <a href={REPO_URL} className={TEXT_LINK}>
                All of it is public
              </a>
              , so anyone can check it.
            </p>
          </TextSection>

          <TextSection id="companies" title="The companies involved">
            <p>
              Vercel hosts the site. Supabase runs the server for accounts and sync. Like any host,
              they see the internet address of each visit, and keep logs for a short time.
              Supabase&apos;s can include your email when you sign in.
            </p>
            <p>
              The sign-in button for Google comes from Google. Opening the Account page while
              you&apos;re signed out loads it, so Google can see that you did, and your internet
              address. No other page contacts Google.
            </p>
            <p>
              Vercel also counts page views for me: the page, the site you came from, a rough
              location, and the kind of device and browser. It uses no cookies and doesn&apos;t say
              who you are. Anything after a &quot;?&quot; in the address is removed first, and nothing
              you type in is ever included.
            </p>
          </TextSection>

          <TextSection id="deleting" title="Deleting it">
            <p>
              <Link href="/account/delete" className={TEXT_LINK}>
                Delete your account
              </Link>{" "}
              and your email, your sign-in and everything you synced are removed from the server right
              away. The hosts&apos; logs, and backups if they keep any, are cleared on their own
              schedule. What&apos;s on your devices stays, unless you choose to erase that too.
            </p>
            <p>
              If you signed in with Google, Google keeps its own note that you did. You can remove it
              in your Google Account settings.
            </p>
          </TextSection>

          <TextSection id="questions" title="Questions">
            <p>
              Ask on{" "}
              <a href={FEEDBACK_URL} className={TEXT_LINK}>
                GitHub
              </a>
              . Questions there are public, so leave out anything about your money.
            </p>
            <p className="text-sm text-muted">Last changed December 24, 2026.</p>
          </TextSection>
        </article>
      </PageBody>
    </>
  );
}
