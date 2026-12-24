"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BackLink } from "@/components/plans/back-link";
import { useSyncStatus } from "@/components/sync/sync-store";
import { showToast } from "@/components/toast";
import { Button, buttonVariants } from "@/components/ui/button";
import { type Account, CONFIRMED_ANYWAY, WRONG_BROWSER } from "@/lib/auth";
import { ACCOUNTS_ON } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { signOut } from "./account-actions";
import { googleCodeHere } from "./google-identity";
import { SignInCard } from "./sign-in-card";
import { accountClient, useAccount } from "./use-account";
import { useSignInCallback } from "./use-callback";

const CARD = "surface p-5 lg:p-[22px]";

/** The encryption and sync code: only for someone signed in. */
const SyncCard = dynamic(() => import("@/components/sync/sync-card"), {
  ssr: false,
  loading: () => (
    <div role="status">
      <h2 className="text-[17px] font-bold">Sync between devices</h2>
      <p className="mt-1 text-sm text-muted">Checking your account…</p>
    </div>
  ),
});

/** Settings, Account: sign in, create an account, sign out, or carry on without one. */
export function AccountView() {
  const account = useAccount();
  const { finishing, problem } = useSignInCallback();
  // A sync passphrase is typed on this page once someone is signed in. No
  // code but Stacked's own should be on it then, so it starts again.
  const restarting = account !== null && googleCodeHere();
  useEffect(() => {
    if (restarting) window.location.reload();
  }, [restarting]);

  return (
    <div className="mx-auto max-w-5xl">
      <BackLink href="/settings" label="Settings" className="mb-2" />
      {problem && !account && (
        <p role="alert" className="mb-4 rounded-lg bg-red-bg px-5 py-3 text-sm font-medium text-red">
          {problem}
          {problem === WRONG_BROWSER && ` ${CONFIRMED_ANYWAY}`}
        </p>
      )}
      <div className="grid items-start gap-4 md:grid-cols-2">
        {!ACCOUNTS_ON ? (
          <section className={CARD}>
            <h2 className="text-[17px] font-bold">Accounts are off</h2>
            <p className="mt-1 text-sm text-muted">
              This copy of Stacked isn&apos;t set up for accounts. Everything else works.
            </p>
          </section>
        ) : finishing || restarting ? (
          <section className={CARD} role="status">
            <h2 className="text-[17px] font-bold">Signing you in…</h2>
            <p className="mt-1 text-sm text-muted">This takes a moment.</p>
          </section>
        ) : account ? (
          <>
            <SignedInCard account={account} />
            <section aria-label="Sync" className={CARD}>
              {/* Someone else signing in starts from the beginning. */}
              <SyncCard key={account.id} account={account} />
            </section>
          </>
        ) : (
          <section className={CARD}>
            <SignInCard />
          </section>
        )}
        {!account && !finishing && <NoAccountCard />}
      </div>
    </div>
  );
}

function SignedInCard({ account }: { account: Account }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const { phase } = useSyncStatus();

  // Checks the saved session with the server: one that was ended elsewhere
  // signs out here too. Offline, it's left as it is.
  useEffect(() => {
    accountClient().catch(() => {});
  }, []);

  async function handleSignOut() {
    setBusy(true);
    setFailed(null);
    const result = await signOut();
    setBusy(false);
    if (result.ok) showToast("Signed out");
    else setFailed(result.message);
  }

  return (
    <section aria-labelledby="signed-in" className={CARD}>
      <h2 id="signed-in" className="text-[17px] font-bold">
        You&apos;re signed in
      </h2>
      <p className="mt-1 text-sm wrap-anywhere">{account.email}</p>
      <p className="mt-3 text-sm text-muted">
        {phase === "on" || phase === "locked"
          ? "Signing out stops syncing on this device. Everything here stays."
          : "Your plans, loans and subscriptions are still stored only in this browser. Signing out doesn't remove them."}
      </p>
      <Button
        variant="outline"
        size="lg"
        className="mt-5 w-full"
        disabled={busy}
        onClick={handleSignOut}
      >
        {busy ? "Signing out…" : "Sign out"}
      </Button>
      {failed && (
        <p role="alert" className="mt-3 text-sm font-medium text-red">
          {failed}
        </p>
      )}
      <Link
        href="/account/delete"
        className="link-draw-host mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-red"
      >
        <span className="link-draw link-draw-rest">Delete your account</span>
      </Link>
    </section>
  );
}

function NoAccountCard() {
  return (
    <section aria-labelledby="no-account" className={CARD}>
      <h2 id="no-account" className="text-[17px] font-bold">
        You don&apos;t need an account
      </h2>
      <p className="mt-1 text-sm text-muted">
        Everything in Stacked works without one. What you add stays in this browser, and an account
        is only for keeping more than one device the same.
      </p>
      <Link
        href="/"
        className={cn(buttonVariants({ variant: "outline", size: "lg" }), "mt-5 w-full")}
      >
        Continue without an account
      </Link>
    </section>
  );
}
