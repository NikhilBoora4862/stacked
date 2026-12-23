"use client";

import Link from "next/link";
import { useState } from "react";
import { BackLink } from "@/components/plans/back-link";
import { Button, buttonVariants } from "@/components/ui/button";
import { ACCOUNT_PATH, newPasswordError, PASSWORD_MIN } from "@/lib/auth";
import { ACCOUNTS_ON } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { setPassword as savePassword } from "./account-actions";
import { CheckEmail } from "./check-email";
import { PasswordField } from "./fields";
import { ForgotForm } from "./forgot-form";
import { useAccount } from "./use-account";
import { useSignInCallback } from "./use-callback";

/**
 * Where the reset link lands. A link that worked signs in, and the form sets
 * the password. A link that didn't never shows the form, even if someone is
 * signed in: it could be for a different account.
 */
export function ResetView() {
  const account = useAccount();
  const { finishing, problem } = useSignInCallback();
  const [sentTo, setSentTo] = useState<string | null>(null);

  return (
    <div className="mx-auto max-w-lg">
      <BackLink href={ACCOUNT_PATH} label="Account" className="mb-2" />
      <section className="surface p-5 lg:p-[22px]">
        {finishing ? (
          <div role="status">
            <h2 className="text-[17px] font-bold">Checking your link…</h2>
            <p className="mt-1 text-sm text-muted">This takes a moment.</p>
          </div>
        ) : account && !problem ? (
          <NewPasswordForm email={account.email} />
        ) : sentTo ? (
          <CheckEmail kind="reset" email={sentTo} onBack={() => window.location.assign(ACCOUNT_PATH)} />
        ) : (
          <div>
            <h2 className="text-[17px] font-bold">Ask for a reset link</h2>
            {problem ? (
              <p role="alert" className="mt-1 mb-4 text-sm font-medium text-red">
                {problem}
              </p>
            ) : (
              <p className="mt-1 mb-4 text-sm text-muted">
                We&apos;ll email you a link to choose a new password.
              </p>
            )}
            {ACCOUNTS_ON ? (
              <ForgotForm onSent={setSentTo} />
            ) : (
              <p className="text-sm text-muted">This copy of Stacked isn&apos;t set up for accounts.</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function NewPasswordForm({ email }: { email: string }) {
  const [password, setPassword] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setShowErrors(true);
    setFailed(null);
    if (newPasswordError(password)) return;
    setBusy(true);
    const result = await savePassword(password);
    setBusy(false);
    if (result.ok) setDone(true);
    else setFailed(result.message);
  }

  if (done) {
    return (
      <div role="status">
        <h2 className="text-[17px] font-bold">Password changed</h2>
        <p className="mt-1 text-sm text-muted">You&apos;re signed in on this device.</p>
        <Link
          href={ACCOUNT_PATH}
          className={cn(buttonVariants({ size: "lg" }), "mt-5 w-full")}
        >
          Go to your account
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <h2 className="text-[17px] font-bold">Choose a new password</h2>
        <p className="mt-1 text-sm text-muted wrap-anywhere">For {email}</p>
      </div>
      {/* Tells a password manager which login to update. */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <PasswordField
        id="new-password"
        label="New password"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN} characters.`}
        error={showErrors ? newPasswordError(password) : undefined}
      />
      {failed && (
        <p role="alert" className="text-sm font-medium text-red">
          {failed}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}
