"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cleanEmail, emailError } from "@/lib/auth";
import { sendReset } from "./account-actions";
import { EmailField } from "./fields";

/** Asks for a link to set a new password. */
export function ForgotForm({
  initialEmail = "",
  onSent,
}: {
  initialEmail?: string;
  onSent: (email: string) => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setShowErrors(true);
    setFailed(null);
    if (emailError(email)) return;
    setBusy(true);
    const result = await sendReset(email);
    setBusy(false);
    if (result.ok) onSent(cleanEmail(email));
    else setFailed(result.message);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <EmailField
        id="reset-email"
        value={email}
        onChange={setEmail}
        error={showErrors ? emailError(email) : undefined}
      />
      {failed && (
        <p role="alert" className="text-sm font-medium text-red">
          {failed}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}
