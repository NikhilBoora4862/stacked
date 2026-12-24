"use client";

import { useEffect, useState } from "react";
import { showToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import type { Account } from "@/lib/auth";
import { changePassphrase, replaceRecoveryKey, type Secret, type SyncKeys } from "@/lib/crypto";
import { keyChangeRefusal, refusalText } from "@/lib/sync-text";
import { StepTitle, TextButton } from "./parts";
import { PassphraseForm } from "./passphrase-form";
import { RecoveryKey } from "./recovery-key";
import { accountRemote } from "./start-sync";
import { findKeys, problemKind } from "./sync-actions";
import { UnlockForm } from "./unlock-form";

export type Managing = "passphrase" | "recovery";

const TITLES: Record<Managing, string> = {
  passphrase: "Change your passphrase",
  recovery: "Make a new recovery key",
};

type Step =
  | { at: "checking" }
  | { at: "problem"; text: string }
  /** Asks for the passphrase or the recovery key: the data key has to be opened to be locked again. */
  | { at: "open"; keys: SyncKeys }
  | { at: "passphrase"; keys: SyncKeys; secret: Secret }
  | { at: "recovery"; keys: SyncKeys; recoveryKey: string };

async function look(userId: string): Promise<Step> {
  try {
    const keys = await findKeys(userId);
    return keys ? { at: "open", keys } : { at: "problem", text: refusalText("key-changed") };
  } catch (error) {
    return { at: "problem", text: refusalText(problemKind(error)) };
  }
}

/**
 * Changes the passphrase, or replaces the recovery key. The data key stays
 * the same, so nothing has to be encrypted again and other devices keep
 * syncing. Only the changed copy is sent, locked, and only at the end.
 */
export function ManageKeys({
  account,
  what,
  onDone,
}: {
  account: Account;
  what: Managing;
  onDone: () => void;
}) {
  const [step, setStep] = useState<Step>({ at: "checking" });
  /** It was sent and nothing came back, so the server may have the new one. */
  const [unsure, setUnsure] = useState(false);

  useEffect(() => {
    let current = true;
    void look(account.id).then((next) => current && setStep(next));
    return () => {
      current = false;
    };
  }, [account.id]);

  async function opened(keys: SyncKeys, secret: Secret) {
    if (what === "passphrase") return setStep({ at: "passphrase", keys, secret });
    const made = await replaceRecoveryKey(account.id, keys, secret);
    if (made) setStep({ at: "recovery", ...made });
  }

  async function finish(keys: SyncKeys, message: string): Promise<string | void> {
    try {
      await (await accountRemote(account.id)).updateKeys(keys, what);
    } catch (error) {
      setUnsure(true);
      return keyChangeRefusal(problemKind(error), what);
    }
    showToast(message);
    onDone();
  }

  return (
    <div key={step.at}>
      <StepTitle focus>{step.at === "recovery" ? "Save your new recovery key" : TITLES[what]}</StepTitle>

      {step.at === "checking" && (
        <p role="status" className="mt-1 text-sm text-muted">
          Checking your account…
        </p>
      )}

      {step.at === "problem" && (
        <>
          <p role="alert" className="mt-1 text-sm font-medium text-red">
            {step.text}
          </p>
          <Button variant="outline" size="lg" className="mt-5 w-full" onClick={onDone}>
            Back
          </Button>
        </>
      )}

      {step.at === "open" && (
        <>
          <p className="mt-1 text-sm text-muted">
            {what === "passphrase"
              ? "First, enter the one you use now. Your recovery key works too."
              : "First, enter your passphrase. The old recovery key keeps working until you've saved the new one."}
          </p>
          <UnlockForm
            userId={account.id}
            email={account.email}
            keys={step.keys}
            submitLabel="Continue"
            busyLabel="Checking…"
            onUnlocked={(_key, secret) => opened(step.keys, secret)}
          >
            <TextButton onClick={onDone}>Cancel</TextButton>
          </UnlockForm>
        </>
      )}

      {step.at === "passphrase" && (
        <>
          <p className="mt-1 text-sm text-muted">
            The old one stops working. Your other devices keep syncing, and ask for the new one the
            next time they need it.
          </p>
          <PassphraseForm
            email={account.email}
            submitLabel="Change passphrase"
            busyLabel="Changing…"
            onCancel={onDone}
            onSubmit={async (passphrase) => {
              const keys = await changePassphrase(account.id, step.keys, step.secret, passphrase);
              if (keys) return finish(keys, "Passphrase changed");
            }}
          />
        </>
      )}

      {step.at === "recovery" && (
        <>
          <p className="mt-1 text-sm text-muted">
            This is the only time it&apos;s shown. The old one stops working once you&apos;ve saved
            this one.
          </p>
          <RecoveryKey
            recoveryKey={step.recoveryKey}
            submitLabel="Use this key"
            busyLabel="Saving…"
            onSaved={() => finish(step.keys, "Recovery key replaced")}
          />
          <div className="mt-1">
            <TextButton onClick={onDone}>
              {unsure ? "Cancel" : "Cancel and keep the old one"}
            </TextButton>
          </div>
        </>
      )}
    </div>
  );
}
