"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BackLink } from "@/components/plans/back-link";
import { ConfirmDialog } from "@/components/plans/confirm-dialog";
import { Tick } from "@/components/sync/parts";
import { Button, buttonVariants } from "@/components/ui/button";
import { useSampleData } from "@/components/use-sample-data";
import { type Account, ACCOUNT_PATH } from "@/lib/auth";
import { ACCOUNTS_ON } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import type { Deleted } from "./delete-account";
import { useAccount } from "./use-account";

const CARD = "surface p-5 lg:p-[22px]";
const LINK = "font-semibold text-amber-text underline decoration-amber-text/40 underline-offset-4 hover:decoration-current";

/** /account/delete: what goes, what stays, and the button. */
export function DeleteView() {
  const account = useAccount();
  const [deleted, setDeleted] = useState<Deleted | null>(null);

  return (
    <div className="mx-auto max-w-5xl">
      <BackLink href={ACCOUNT_PATH} label="Account" className="mb-2" />
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <section className={CARD}>
          {deleted && !account ? (
            <AllDone {...deleted} />
          ) : !ACCOUNTS_ON ? (
            <>
              <h2 className="text-[17px] font-bold">Accounts are off</h2>
              <p className="mt-1 text-sm text-muted">
                This copy of Stacked isn&apos;t set up for accounts, so there&apos;s nothing to
                delete.
              </p>
            </>
          ) : account ? (
            <DeleteForm key={account.id} account={account} onDeleted={setDeleted} />
          ) : (
            <>
              <h2 className="text-[17px] font-bold">Sign in first</h2>
              <p className="mt-1 text-sm text-muted">
                Only you can delete your account, so sign in to it, then choose &quot;Delete your
                account&quot; on the Account page.
              </p>
              <Link href={ACCOUNT_PATH} className={cn(buttonVariants({ size: "lg" }), "mt-5 w-full")}>
                Sign in
              </Link>
            </>
          )}
        </section>
        <section aria-labelledby="what-goes" className={CARD}>
          <h2 id="what-goes" className="text-[17px] font-bold">
            What gets deleted
          </h2>
          <div className="mt-1 space-y-3 text-sm text-muted">
            <p>
              From the server, straight away: your email, your sign-in, and everything you synced,
              along with the locked keys that open it.
            </p>
            <p>
              Not from your devices. What you&apos;ve added stays on each one, and Stacked keeps
              working without an account. They stop syncing with each other.
            </p>
            <p>
              The company that runs the server keeps its own logs for a short time.{" "}
              <Link href="/privacy" className={LINK}>
                The privacy page
              </Link>{" "}
              says what&apos;s in them.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

function DeleteForm({
  account,
  onDeleted,
}: {
  account: Account;
  onDeleted: (deleted: Deleted) => void;
}) {
  const sample = useSampleData();
  const [erase, setErase] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  async function handleDelete() {
    setConfirming(false);
    setBusy(true);
    setFailed(null);
    let result: Deleted | string;
    try {
      const { deleteAccount } = await import("./delete-account");
      result = await deleteAccount(account.id, erase && sample === "off");
    } catch {
      // The code for it couldn't be downloaded, so nothing was asked.
      result = "Couldn't reach the server, so nothing was deleted. Check your connection and try again.";
    }
    if (typeof result !== "string") return onDeleted(result);
    setFailed(result);
    setBusy(false);
  }

  return (
    <>
      <h2 className="text-[17px] font-bold">Delete your account</h2>
      <p className="mt-1 text-sm wrap-anywhere">{account.email}</p>
      <p className="mt-3 text-sm text-muted">
        This can&apos;t be undone. You can make a new account later, but it starts empty.
      </p>
      <div className="mt-3">
        {sample === "off" ? (
          <Tick
            id="erase"
            checked={erase}
            onChange={setErase}
            hint={
              <>
                Plans, payments, subscriptions, loans, bills, pay info and imported statements. It
                can&apos;t be undone, so{" "}
                <Link href="/data" className={LINK}>
                  export a backup
                </Link>{" "}
                first if you might want it.
              </>
            }
          >
            Also erase everything on this device
          </Tick>
        ) : (
          <p className="text-sm text-muted">
            You&apos;re viewing sample data. To erase what&apos;s on this device too, exit it first.
          </p>
        )}
      </div>
      <Button
        variant="destructive"
        size="lg"
        className="mt-5 w-full"
        disabled={busy}
        onClick={() => setConfirming(true)}
      >
        {busy ? "Deleting…" : "Delete my account"}
      </Button>
      {failed && (
        <p role="alert" className="mt-3 text-sm font-medium text-red">
          {failed}
        </p>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete your account?"
        description={`${account.email} and everything synced to it will be deleted from the server. This can't be undone.`}
        note={
          erase && sample === "off"
            ? "Everything Stacked keeps on this device will be erased too."
            : "What's on this device stays."
        }
        confirmLabel={erase && sample === "off" ? "Delete and erase" : "Delete account"}
        onConfirm={handleDelete}
      />
    </>
  );
}

function AllDone({ device }: Deleted) {
  const heading = useRef<HTMLHeadingElement>(null);
  // The button that was pressed is gone; move focus here so it isn't lost.
  useEffect(() => heading.current?.focus(), []);
  return (
    <>
      <h2 ref={heading} tabIndex={-1} className="text-[17px] font-bold outline-none">
        Your account is deleted
      </h2>
      {device === "not-erased" ? (
        <p role="alert" className="mt-1 text-sm font-medium text-red">
          But this device couldn&apos;t be erased. To finish, clear this site&apos;s data in your
          browser&apos;s settings.
        </p>
      ) : (
        <p className="mt-1 text-sm text-muted">
          {device === "erased"
            ? "Everything Stacked kept on this device is erased too."
            : "Everything you've added is still on this device."}
        </p>
      )}
      <Link href="/" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "mt-5 w-full")}>
        Go to Stacked
      </Link>
    </>
  );
}
