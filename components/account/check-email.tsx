"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { resendConfirmation, sendLink, sendReset } from "./account-actions";

export type SentKind = "confirm" | "link" | "reset";

const RESEND = { confirm: resendConfirmation, link: sendLink, reset: sendReset };

/** After an email goes out: where it went, what to do, and another go. */
export function CheckEmail({
  kind,
  email,
  onBack,
}: {
  kind: SentKind;
  email: string;
  onBack: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  // The form this replaced had focus; move it here so it isn't lost.
  useEffect(() => heading.current?.focus(), []);

  async function again() {
    setBusy(true);
    setNote(null);
    const result = await RESEND[kind](email);
    setBusy(false);
    setNote(result.ok ? { ok: true, text: "Sent again." } : { ok: false, text: result.message });
  }

  const address = <strong className="font-semibold text-ink wrap-anywhere">{email}</strong>;
  return (
    <div>
      <h2 ref={heading} tabIndex={-1} className="text-[17px] font-bold outline-none">
        Check your email
      </h2>
      <div className="mt-1 space-y-3 text-sm text-muted">
        {kind === "confirm" && (
          <>
            <p>We sent a link to {address}. Open it in this browser to finish creating your account.</p>
            <p>
              Nothing there? Check your spam folder. If you already have an account with this email,
              sign in instead.
            </p>
          </>
        )}
        {kind === "link" && (
          <p>
            We sent a link to {address}. Open it in this browser and you&apos;re signed in. It works
            once.
          </p>
        )}
        {kind === "reset" && (
          <p>
            If {address} has an account, a link to choose a new password is on its way. Open it in
            this browser.
          </p>
        )}
      </div>
      <div className="mt-5 flex flex-col gap-3">
        <Button variant="outline" size="lg" className="w-full" disabled={busy} onClick={again}>
          {busy ? "Sending…" : "Send it again"}
        </Button>
        <Button variant="ghost" size="lg" className="w-full" onClick={onBack}>
          Back to sign in
        </Button>
      </div>
      {note && (
        <p
          role={note.ok ? "status" : "alert"}
          className={note.ok ? "mt-3 text-sm" : "mt-3 text-sm font-medium text-red"}
        >
          {note.text}
        </p>
      )}
    </div>
  );
}
