"use client";

import { DownloadIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { summarize } from "@/lib/backup";
import type { Choice } from "@/lib/sync-local";
import { UNREADABLE } from "@/lib/sync-text";
import { cn } from "@/lib/utils";
import { Failed } from "./parts";
import { downloadAccount, downloadThisDevice, type Meeting, useTask } from "./sync-actions";

/** This device and the account both have data: which to keep. Nothing's been touched yet. */
export function ChooseSide({
  meeting: { got, sides },
  onChoose,
}: {
  meeting: Meeting;
  onChoose: (choice: Choice) => Promise<string | void>;
}) {
  const [choice, setChoice] = useState<Choice>("merge");
  const { busy, failed, run } = useTask();
  const { different } = sides;

  const options: { value: Choice; title: string; text: string; submit: string }[] = [
    {
      value: "merge",
      title: "Keep both",
      text:
        (different > 0
          ? `Puts everything together. ${different === 1 ? "One item is" : `${different} items are`} different in the two places, and your account's version is kept. `
          : "Puts everything together. ") + "Anything you added separately in both will show up twice.",
      submit: "Keep both",
    },
    {
      value: "account",
      title: "Keep what's in your account",
      text: "Replaces the data on this device. Transactions you imported here stay.",
      submit: "Replace this device's data",
    },
    {
      value: "device",
      title: "Keep what's on this device",
      text: "Replaces the data in your account, and on your other devices the next time they sync.",
      submit: "Replace my account's data",
    },
  ];
  const chosen = options.find((o) => o.value === choice)!;
  // What would be replaced is what's worth a copy.
  const account = choice === "device";

  return (
    <form
      className="mt-1 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => onChoose(choice));
      }}
    >
      <p className="text-sm text-muted">
        This device has {summarize(sides.device)}. Your account has {summarize(sides.account)}.
        Nothing has been changed yet.
      </p>
      <fieldset className="space-y-2">
        <legend className="sr-only">What to keep</legend>
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3",
              o.value === choice ? "border-amber-text bg-surface-2" : "border-line-2",
            )}
          >
            <input
              type="radio"
              name="keep"
              value={o.value}
              checked={o.value === choice}
              onChange={() => setChoice(o.value)}
              className="mt-0.5 size-[18px] shrink-0 cursor-pointer accent-amber-text"
            />
            <span>
              <span className="block text-sm font-semibold">{o.title}</span>
              <span className="mt-0.5 block text-[13px] text-muted">{o.text}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {got.unreadable > 0 && <p className="text-[13px] text-muted">{UNREADABLE}</p>}
      <div>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full"
          disabled={busy}
          onClick={() => run(() => (account ? downloadAccount(sides) : downloadThisDevice()))}
        >
          <DownloadIcon strokeWidth={1.8} />
          {account ? "Back up my account first" : "Back up this device first"}
        </Button>
        <p className="mt-2 text-[13px] text-muted">
          Saves a file you can import again from Settings, Your data.
        </p>
      </div>
      <Failed>{failed}</Failed>
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? "Working…" : chosen.submit}
      </Button>
    </form>
  );
}
