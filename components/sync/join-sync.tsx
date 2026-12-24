"use client";

import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/plans/confirm-dialog";
import { Button } from "@/components/ui/button";
import type { Account } from "@/lib/auth";
import { canEncrypt, createKeys, type SyncKeys } from "@/lib/crypto";
import type { ProblemKind } from "@/lib/sync-engine";
import type { HeldKey } from "@/lib/sync-local";
import { CHANGED_SINCE, FOREIGN, problemText, refusalText, STATEMENTS_STAY } from "@/lib/sync-text";
import { ChooseSide } from "./choose-side";
import { StepTitle, TextButton } from "./parts";
import { PassphraseForm } from "./passphrase-form";
import { RecoveryKey } from "./recovery-key";
import {
  findKeys,
  joinAccount,
  joinWith,
  type Meeting,
  type NewKeys,
  problemKind,
  setUpSync,
  startOver,
} from "./sync-actions";
import { UnlockForm } from "./unlock-form";

type Step =
  | { at: "checking" }
  | { at: "problem"; kind: ProblemKind }
  /** Nobody has turned sync on for this account. */
  | { at: "offer" }
  | { at: "passphrase" }
  | { at: "recovery"; made: NewKeys; remember: boolean }
  /** The account has data: open it here. */
  | { at: "unlock"; keys: SyncKeys }
  | { at: "choose"; key: HeldKey; remember: boolean; meeting: Meeting };

/** Asks the account whether it syncs yet. */
async function look(userId: string): Promise<Step> {
  try {
    const keys = await findKeys(userId);
    return keys ? { at: "unlock", keys } : { at: "offer" };
  } catch (error) {
    return { at: "problem", kind: problemKind(error) };
  }
}

/**
 * Everything between being signed in and this device syncing. Nothing is
 * sent before the recovery key has been saved, and nothing on this device
 * changes before there's been an answer to what to keep.
 */
export function JoinSync({ account, locked, stopped, foreign }: {
  account: Account;
  /** This device already syncs, and only needs the passphrase. */
  locked: boolean;
  /** It did until a moment ago: say why it stopped. */
  stopped: ProblemKind | null;
  /** What's on it last synced with someone else's account. */
  foreign: boolean;
}) {
  const [step, setStep] = useState<Step>({ at: "checking" });
  const [moved, setMoved] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let current = true;
    void look(account.id).then((next) => current && setStep(next));
    return () => {
      current = false;
    };
  }, [account.id]);

  function go(next: Step) {
    setMoved(true);
    setStep(next);
  }

  async function lookAgain() {
    go({ at: "checking" });
    setStep(await look(account.id));
  }

  return (
    <div key={step.at}>
      {stopped && step.at !== "checking" && (
        <p className="mb-4 rounded-lg bg-surface-2 px-4 py-3 text-sm">{problemText(stopped)}</p>
      )}

      {step.at === "checking" && (
        <div role="status">
          <StepTitle focus={false}>Sync between devices</StepTitle>
          <p className="mt-1 text-sm text-muted">Checking your account…</p>
        </div>
      )}

      {step.at === "problem" && (
        <>
          <StepTitle focus={moved}>
            {step.kind === "unavailable" ? "Sync isn't available yet" : "Sync between devices"}
          </StepTitle>
          <p className="mt-1 text-sm text-muted">
            {step.kind === "unavailable" ? problemText(step.kind) : refusalText(step.kind)}
          </p>
          <Button
            variant="outline"
            size="lg"
            className="mt-5 w-full"
            onClick={lookAgain}
          >
            Try again
          </Button>
        </>
      )}

      {step.at === "offer" && (
        <>
          <StepTitle focus={moved}>Sync between devices</StepTitle>
          <div className="mt-1 space-y-3 text-sm text-muted">
            <p>
              Optional. Keeps your plans, payments, subscriptions, loans, bills and pay info the same
              on every device you sign in on.
            </p>
            <p>
              They&apos;re encrypted on this device before they&apos;re sent, with a passphrase only
              you know. The server keeps a copy it can&apos;t read.
            </p>
            <p>{STATEMENTS_STAY}</p>
          </div>
          {foreign && (
            <p className="mt-4 rounded-lg bg-surface-2 px-4 py-3 text-sm">
              {FOREIGN} If you set up sync, it goes into this one too.
            </p>
          )}
          {canEncrypt() ? (
            <Button size="lg" className="mt-5 w-full" onClick={() => go({ at: "passphrase" })}>
              Set up sync
            </Button>
          ) : (
            <p className="mt-4 text-sm font-medium">
              This browser can&apos;t encrypt on this page, so sync can&apos;t be turned on here.
            </p>
          )}
        </>
      )}

      {step.at === "passphrase" && (
        <>
          <StepTitle focus={moved}>Choose a sync passphrase</StepTitle>
          <p className="mt-1 text-sm text-muted">
            It encrypts your data, and it never leaves this device. Don&apos;t use your account
            password: nobody can reset this one for you.
          </p>
          <PassphraseForm
            email={account.email}
            submitLabel="Continue"
            busyLabel="Making your keys…"
            askToRemember
            onCancel={() => go({ at: "offer" })}
            onSubmit={async (passphrase, remember) =>
              go({ at: "recovery", made: await createKeys(account.id, passphrase), remember })
            }
          />
        </>
      )}

      {step.at === "recovery" && (
        <>
          <StepTitle focus={moved}>Save your recovery key</StepTitle>
          <p className="mt-1 text-sm text-muted">
            It opens your synced data if you forget your passphrase. This is the only time it&apos;s
            shown, so keep it somewhere safe, like a password manager.
          </p>
          <RecoveryKey
            recoveryKey={step.made.recoveryKey}
            submitLabel="Turn on sync"
            busyLabel="Turning on sync…"
            onSaved={async () => {
              // False: another device turned it on first, so unlock that instead.
              if (!(await setUpSync(account.id, step.made, step.remember))) await lookAgain();
            }}
          />
        </>
      )}

      {step.at === "unlock" && (
        <>
          <StepTitle focus={moved}>
            {locked ? "Sync is waiting for you" : "Open your synced data"}
          </StepTitle>
          <p className="mt-1 text-sm text-muted">
            {locked
              ? "Your passphrase isn't saved on this device, so enter it to start syncing again. Until then your changes are kept here."
              : "Your account already has data from another device. Your sync passphrase opens it here."}
          </p>
          {foreign && (
            <p className="mt-4 rounded-lg bg-surface-2 px-4 py-3 text-sm">
              {FOREIGN} You&apos;ll be asked before it goes into this one.
            </p>
          )}
          <UnlockForm
            userId={account.id}
            email={account.email}
            keys={step.keys}
            submitLabel="Unlock"
            busyLabel="Unlocking…"
            askToRemember
            onUnlocked={async (key, _secret, remember) => {
              const meeting = await joinWith(key, remember);
              if (meeting) go({ at: "choose", key, remember, meeting });
            }}
          >
            <TextButton onClick={() => setConfirming(true)}>Lost both? Start over</TextButton>
          </UnlockForm>
          <ConfirmDialog
            open={confirming}
            onOpenChange={setConfirming}
            title="Delete your synced data?"
            description="Nobody can open it without your passphrase or your recovery key. Starting over deletes it from your account for good, then you can set up sync again."
            note="What's on this device and your other devices stays. Anything that was only in your account is lost."
            confirmLabel="Delete and start over"
            onConfirm={() => {
              setConfirming(false);
              const { keyId } = step.keys;
              go({ at: "checking" });
              startOver(account.id, keyId).then(lookAgain, (error: unknown) =>
                setStep({ at: "problem", kind: problemKind(error) }),
              );
            }}
          />
        </>
      )}

      {step.at === "choose" && (
        <>
          <StepTitle focus={moved}>Which data do you want to keep?</StepTitle>
          <ChooseSide
            meeting={step.meeting}
            onChoose={async (choice) => {
              const again = await joinAccount(step.key, step.meeting, choice, step.remember);
              if (!again) return;
              setStep({ ...step, meeting: again });
              return CHANGED_SINCE;
            }}
          />
        </>
      )}
    </div>
  );
}
