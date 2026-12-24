"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SegmentedControl } from "@/components/segmented-control";
import { Button } from "@/components/ui/button";
import {
  cleanEmail,
  emailError,
  newPasswordError,
  PASSWORD_MIN,
  passwordError,
} from "@/lib/auth";
import { sendLink, signIn, signInWithGoogle, signUp, type Result } from "./account-actions";
import { CheckEmail, type SentKind } from "./check-email";
import { EmailField, PasswordField } from "./fields";
import { ForgotForm } from "./forgot-form";
import { GoogleButton } from "./google-button";
import { signInWithGoogleToken } from "./google-token";

type Mode = "sign-in" | "create";

const MODES: { value: Mode; label: string }[] = [
  { value: "sign-in", label: "Sign in" },
  { value: "create", label: "Create account" },
];

/** "google-page" leaves for Google's full page; "google" has its answer already. */
type Busy = "password" | "link" | "google" | "google-page";

/**
 * The three ways in: Google, an email and password, or a link by email.
 * Signing in needs nothing from here afterwards: the page watches the
 * account and swaps this card out.
 */
export function SignInCard() {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [forgot, setForgot] = useState(false);
  const [sent, setSent] = useState<{ kind: SentKind; email: string } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  /** Which fields have been asked for: the link needs only the email. */
  const [checked, setChecked] = useState<"none" | "email" | "both">("none");
  const [busy, setBusy] = useState<Busy | null>(null);
  const [failed, setFailed] = useState<Extract<Result, { ok: false }> | null>(null);

  // Back from Google's page with the browser's Back button: the page may be
  // restored exactly as it was left, mid-press.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setBusy(null);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const creating = mode === "create";
  const emailProblem = emailError(email);
  const passwordProblem = creating ? newPasswordError(password) : passwordError(password);

  async function attempt(kind: Busy, action: () => Promise<Result>): Promise<boolean> {
    setBusy(kind);
    setFailed(null);
    const result = await action();
    if (!result.ok) setFailed(result);
    // Google is taking the page away: stay busy until it does.
    if (kind !== "google-page" || !result.ok) setBusy(null);
    return result.ok;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setChecked("both");
    setFailed(null);
    if (emailProblem || passwordProblem) return;
    const ok = await attempt("password", () =>
      creating ? signUp(email, password) : signIn(email, password),
    );
    if (!ok) return;
    setPassword("");
    setChecked("none");
    if (creating) setSent({ kind: "confirm", email: cleanEmail(email) });
  }

  async function handleLink() {
    setChecked("email");
    setFailed(null);
    if (emailProblem) return;
    if (await attempt("link", () => sendLink(email))) {
      setSent({ kind: "link", email: cleanEmail(email) });
    }
  }

  function backToSignIn() {
    setSent(null);
    setForgot(false);
    setMode("sign-in");
    setChecked("none");
    setFailed(null);
  }

  if (sent) return <CheckEmail {...sent} onBack={backToSignIn} />;

  if (forgot) {
    return (
      <div>
        <h2 className="text-[17px] font-bold">Forgot your password?</h2>
        <p className="mt-1 mb-4 text-sm text-muted">
          We&apos;ll email you a link to choose a new one.
        </p>
        <ForgotForm
          initialEmail={email}
          onSent={(to) => setSent({ kind: "reset", email: to })}
        />
        <Button variant="ghost" size="lg" className="mt-3 w-full" onClick={backToSignIn}>
          Back to sign in
        </Button>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-[17px] font-bold">{creating ? "Create an account" : "Sign in"}</h2>
      <SegmentedControl
        label="Sign in or create an account"
        options={MODES}
        value={mode}
        onChange={(next) => {
          setMode(next);
          setChecked("none");
          setFailed(null);
        }}
        className="mt-4"
      />

      <div className="mt-5">
        <GoogleButton
          working={
            busy === "google" ? "Signing in…" : busy === "google-page" ? "Opening Google…" : null
          }
          disabled={busy !== null}
          onToken={(token, nonce) =>
            void attempt("google", () => signInWithGoogleToken(token, nonce))
          }
          onPage={() => void attempt("google-page", signInWithGoogle)}
        />
      </div>

      <p className="my-4 flex items-center gap-3 text-[13px] text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
        or use your email
      </p>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <EmailField
          id="account-email"
          value={email}
          onChange={setEmail}
          error={checked !== "none" ? emailProblem : undefined}
        />
        <PasswordField
          // A fresh field per mode, so a password manager fills or suggests.
          key={mode}
          id="account-password"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete={creating ? "new-password" : "current-password"}
          hint={creating ? `At least ${PASSWORD_MIN} characters.` : undefined}
          error={checked === "both" ? passwordProblem : undefined}
        />
        {failed && (
          <div role="alert" className="text-sm font-medium text-red">
            <p>{failed.message}</p>
            {failed.unconfirmed && (
              <button
                type="button"
                className="link-draw-host inline-flex min-h-11 items-center font-semibold text-amber-text"
                onClick={() => setSent({ kind: "confirm", email: cleanEmail(email) })}
              >
                <span className="link-draw link-draw-rest">I can&apos;t find that email</span>
              </button>
            )}
          </div>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={busy !== null}>
          {creating
            ? busy === "password" ? "Creating…" : "Create account"
            : busy === "password" ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <div className="mt-3">
        <Button
          variant="outline"
          size="lg"
          className="w-full"
          disabled={busy !== null}
          onClick={handleLink}
        >
          {busy === "link" ? "Sending…" : "Email me a link instead"}
        </Button>
        <p className="mt-2 text-[13px] text-muted">
          No password needed. If you&apos;re new, the link creates your account.
        </p>
      </div>

      {!creating && (
        <button
          type="button"
          className="link-draw-host mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-amber-text"
          onClick={() => {
            setForgot(true);
            setFailed(null);
          }}
        >
          <span className="link-draw link-draw-rest">Forgot your password?</span>
        </button>
      )}

      <p className="mt-3 border-t border-line pt-4 text-[13px] text-muted">
        An account stores your email. What you sync is encrypted on your device first.{" "}
        <Link
          href="/privacy"
          className="font-semibold text-amber-text underline decoration-amber-text/40 underline-offset-4 hover:decoration-current"
        >
          Privacy
        </Link>
      </p>
    </div>
  );
}
