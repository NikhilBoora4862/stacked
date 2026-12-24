"use client";

import { useState } from "react";
import { PasswordField } from "@/components/account/fields";
import { Button } from "@/components/ui/button";
import {
  newPassphraseError,
  normalizePassphrase,
  PASSPHRASE_MIN,
  passphraseWarning,
} from "@/lib/passphrase";
import { useTask } from "./sync-actions";
import { Failed, Tick } from "./parts";

/** Saved by a password manager under its own name, not over the account's password. */
export const passphraseLogin = (email: string) => `${email} (sync passphrase)`;

/** Chooses a passphrase, typed twice. An easy one gets a warning, then goes through. */
export function PassphraseForm({
  email,
  submitLabel,
  busyLabel,
  askToRemember = false,
  onSubmit,
  onCancel,
}: {
  email: string;
  submitLabel: string;
  busyLabel: string;
  askToRemember?: boolean;
  onSubmit: (passphrase: string, remember: boolean) => Promise<string | void>;
  onCancel: () => void;
}) {
  const [passphrase, setPassphrase] = useState("");
  const [again, setAgain] = useState("");
  const [remember, setRemember] = useState(false);
  const [checked, setChecked] = useState(false);
  /** The weak passphrase someone has been warned about. */
  const [warned, setWarned] = useState<string | null>(null);
  const { busy, failed, run } = useTask();

  const problem = newPassphraseError(passphrase);
  const mismatch =
    normalizePassphrase(passphrase) === normalizePassphrase(again)
      ? undefined
      : "The two don't match.";
  const warning = warned === passphrase ? passphraseWarning(passphrase, email) : undefined;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setChecked(true);
    if (problem || mismatch) return;
    if (warned !== passphrase && passphraseWarning(passphrase, email)) {
      setWarned(passphrase);
      return;
    }
    void run(() => onSubmit(passphrase, remember));
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
      <input type="text" autoComplete="username" value={passphraseLogin(email)} readOnly hidden />
      <PasswordField
        id="new-passphrase"
        label="Sync passphrase"
        kind="passphrase"
        value={passphrase}
        onChange={setPassphrase}
        autoComplete="new-password"
        hint={`At least ${PASSPHRASE_MIN} characters. Four or five unrelated words work well.`}
        error={checked ? problem : undefined}
      />
      <PasswordField
        id="new-passphrase-again"
        label="Type it again"
        kind="passphrase"
        value={again}
        onChange={setAgain}
        autoComplete="new-password"
        error={checked && !problem ? mismatch : undefined}
      />
      {askToRemember && <RememberTick checked={remember} onChange={setRemember} />}
      <p className="rounded-lg bg-surface-2 px-4 py-3 text-sm">
        If you lose both your passphrase and your recovery key, the data in your account can&apos;t
        be recovered. What&apos;s on your devices isn&apos;t affected.
      </p>
      {warning && (
        <p role="alert" className="text-sm font-medium text-red">
          {warning}
        </p>
      )}
      <Failed>{failed}</Failed>
      <div className="flex flex-col gap-3">
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? busyLabel : warning ? "Use it anyway" : submitLabel}
        </Button>
        <Button type="button" variant="ghost" size="lg" className="w-full" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function RememberTick({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Tick
      id="remember"
      checked={checked}
      onChange={onChange}
      hint="Skips the passphrase here. Only tick this on a device that's yours."
    >
      Remember on this device
    </Tick>
  );
}
