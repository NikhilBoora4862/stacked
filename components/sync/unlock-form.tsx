"use client";

import { useState } from "react";
import { PasswordField } from "@/components/account/fields";
import { describedBy, Field } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { recoveryKeyError, type Secret, type SyncKeys } from "@/lib/crypto";
import { passphraseError } from "@/lib/passphrase";
import type { HeldKey } from "@/lib/sync-local";
import { Failed, TextButton } from "./parts";
import { passphraseLogin, RememberTick } from "./passphrase-form";
import { openKeys, useTask } from "./sync-actions";

/** Asks for the passphrase, or the recovery key instead of it. */
export function UnlockForm({
  userId,
  email,
  keys,
  submitLabel,
  busyLabel,
  askToRemember = false,
  onUnlocked,
  children,
}: {
  userId: string;
  email: string;
  keys: SyncKeys;
  submitLabel: string;
  busyLabel: string;
  askToRemember?: boolean;
  onUnlocked: (key: HeldKey, secret: Secret, remember: boolean) => Promise<string | void>;
  /** More ways out, under the form. */
  children?: React.ReactNode;
}) {
  const [by, setBy] = useState<"passphrase" | "recovery">("passphrase");
  const [value, setValue] = useState("");
  const [remember, setRemember] = useState(false);
  const [checked, setChecked] = useState(false);
  const { busy, failed, run, clear } = useTask();

  const problem = by === "passphrase" ? passphraseError(value) : recoveryKeyError(value);
  const error = checked ? problem : undefined;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setChecked(true);
    if (problem) return;
    const secret: Secret = by === "passphrase" ? { passphrase: value } : { recoveryKey: value };
    void run(async () => {
      const key = await openKeys(userId, keys, secret);
      if (key) return onUnlocked(key, secret, remember);
      return by === "passphrase"
        ? "That isn't the passphrase for this account's data. Check it and try again."
        : "That isn't the recovery key for this account's data. If you made a new one, only that one works.";
    });
  }

  function switchTo(next: "passphrase" | "recovery") {
    setBy(next);
    setValue("");
    setChecked(false);
    clear();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
      <input type="text" autoComplete="username" value={passphraseLogin(email)} readOnly hidden />
      {by === "passphrase" ? (
        <PasswordField
          id="passphrase"
          label="Sync passphrase"
          kind="passphrase"
          value={value}
          onChange={setValue}
          autoComplete="current-password"
          error={error}
        />
      ) : (
        <Field id="recovery-key" label="Recovery key" error={error}>
          <Input
            id="recovery-key"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={value}
            aria-invalid={!!error}
            aria-describedby={describedBy("recovery-key", { error })}
            onChange={(e) => setValue(e.target.value)}
          />
        </Field>
      )}
      {askToRemember && <RememberTick checked={remember} onChange={setRemember} />}
      <Failed>{failed}</Failed>
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? busyLabel : submitLabel}
      </Button>
      <div className="flex flex-col items-start">
        {by === "passphrase" ? (
          <TextButton onClick={() => switchTo("recovery")}>Use your recovery key instead</TextButton>
        ) : (
          <TextButton onClick={() => switchTo("passphrase")}>Use your passphrase instead</TextButton>
        )}
        {children}
      </div>
    </form>
  );
}
