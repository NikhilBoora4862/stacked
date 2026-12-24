"use client";

import { CopyIcon, DownloadIcon } from "lucide-react";
import { useState } from "react";
import { showToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { downloadFile } from "@/lib/download";
import { formatDateWithYear, todayISO } from "@/lib/format";
import { SITE_URL } from "@/lib/site";
import { Failed, Tick } from "./parts";
import { useTask } from "./sync-actions";

/** Shows a new recovery key, the only time it's ever shown. */
export function RecoveryKey({
  recoveryKey,
  submitLabel,
  busyLabel,
  onSaved,
}: {
  recoveryKey: string;
  submitLabel: string;
  busyLabel: string;
  onSaved: () => Promise<string | void>;
}) {
  const [saved, setSaved] = useState(false);
  const [checked, setChecked] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const { busy, failed, run } = useTask();

  async function copy() {
    try {
      await navigator.clipboard.writeText(recoveryKey);
      setCopyFailed(false);
      showToast("Recovery key copied");
    } catch {
      setCopyFailed(true);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setChecked(true);
    if (saved) void run(onSaved);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
      <p
        aria-label="Recovery key"
        className="rounded-lg bg-surface-2 px-2 py-4 text-center text-base leading-relaxed font-bold tracking-wide select-all"
      >
        {/* Four groups to a line where all eight don't fit. */}
        <span className="inline-block">{recoveryKey.slice(0, 20)}</span>
        <span className="inline-block">{recoveryKey.slice(20)}</span>
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="outline" size="lg" onClick={copy}>
          <CopyIcon strokeWidth={1.8} /> Copy
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={() => downloadFile("stacked-recovery-key.txt", recoveryFile(recoveryKey), "text/plain")}
        >
          <DownloadIcon strokeWidth={1.8} /> Download
        </Button>
      </div>
      {copyFailed && <Failed>Couldn&apos;t copy it. Select it above and copy it yourself.</Failed>}
      <Tick
        id="recovery-saved"
        checked={saved}
        onChange={setSaved}
        error={checked && !saved ? "Save your recovery key somewhere, then tick this." : undefined}
      >
        I&apos;ve saved my recovery key
      </Tick>
      <Failed>{failed}</Failed>
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? busyLabel : submitLabel}
      </Button>
    </form>
  );
}

const recoveryFile = (recoveryKey: string) => `Stacked recovery key

${recoveryKey}

It opens the data you sync with Stacked if you forget your sync passphrase.
Keep it somewhere safe: anyone who has it and can sign in to your account
can read that data.

Made on ${formatDateWithYear(todayISO())}
${SITE_URL}/account
`;
