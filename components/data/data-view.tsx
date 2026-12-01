"use client";

import { DownloadIcon, UploadIcon } from "lucide-react";
import { useRef, useState } from "react";
import { ConfirmDialog } from "@/components/plans/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  backupFileName,
  buildBackupFile,
  MAX_BACKUP_BYTES,
  parseBackup,
  serializeBackup,
  summarize,
  type BackupData,
} from "@/lib/backup";
import { isDemoMode } from "@/lib/db";
import { formatDueDate, todayISO } from "@/lib/format";
import { readAllData, replaceAllData } from "@/lib/repo";

type Pending = {
  data: BackupData;
  current: BackupData;
  exportedOn: string | null;
};

export function DataView() {
  // The one place this page reads the clock; everything below gets it as a prop.
  const [today] = useState(() => todayISO());
  const [demo] = useState(() => isDemoMode());
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  async function handleExport() {
    setMessage(null);
    try {
      const data = await readAllData();
      const json = serializeBackup(
        buildBackupFile(data, new Date().toISOString()),
      );
      const url = URL.createObjectURL(
        new Blob([json], { type: "application/json" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = backupFileName(today);
      a.click();
      URL.revokeObjectURL(url);
      setMessage({ tone: "ok", text: `Exported ${summarize(data)}.` });
    } catch {
      setMessage({
        tone: "error",
        text: "Couldn't export. Your browser may be blocking storage.",
      });
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // let the same file be picked again
    if (!file) return;
    setMessage(null);
    if (file.size > MAX_BACKUP_BYTES) {
      setMessage({
        tone: "error",
        text: "That file is too large to be a Stacked backup.",
      });
      return;
    }
    const result = parseBackup(await file.text());
    if (!result.ok) {
      setMessage({ tone: "error", text: result.error });
      return;
    }
    setPending({
      data: result.data,
      current: await readAllData(),
      exportedOn: result.summary.exportedOn,
    });
  }

  async function confirmImport() {
    if (!pending) return;
    const { data } = pending;
    setPending(null);
    try {
      await replaceAllData(data);
      setMessage({ tone: "ok", text: `Imported ${summarize(data)}.` });
    } catch {
      setMessage({
        tone: "error",
        text: "Couldn't import. Nothing was changed.",
      });
    }
  }

  const hasCurrent =
    pending &&
    (pending.current.plans.length > 0 || pending.current.paySchedule);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Your data</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Everything is stored only in this browser. Export a backup to move it
          to another device or keep a copy.
        </p>
      </div>

      {demo && (
        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          Exit demo mode to export or import your data.
        </p>
      )}

      <section
        aria-labelledby="export"
        className="space-y-2 rounded-xl border bg-card p-4"
      >
        <h2 id="export" className="font-semibold">
          Export
        </h2>
        <p className="text-sm text-muted-foreground">
          Downloads a JSON file of your plans, payment statuses and pay
          schedule.
        </p>
        <Button
          className="h-11 w-full text-base"
          onClick={handleExport}
          disabled={demo}
        >
          <DownloadIcon /> Export my data
        </Button>
      </section>

      <section
        aria-labelledby="import"
        className="space-y-2 rounded-xl border bg-card p-4"
      >
        <h2 id="import" className="font-semibold">
          Import
        </h2>
        <p className="text-sm text-muted-foreground">
          Restores a Stacked backup. You&apos;ll be asked before anything is
          replaced.
        </p>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={handleFile}
        />
        <Button
          variant="outline"
          className="h-11 w-full text-base"
          onClick={() => fileInput.current?.click()}
          disabled={demo}
        >
          <UploadIcon /> Import a backup
        </Button>
      </section>

      {message && (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={
            message.tone === "error" ? "text-sm text-destructive" : "text-sm"
          }
        >
          {message.text}
        </p>
      )}

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title="Replace your data?"
        description={
          pending
            ? `${
                hasCurrent
                  ? `Your ${summarize(pending.current)} will be replaced with`
                  : "This will load"
              } ${summarize(pending.data)} from ${
                pending.exportedOn
                  ? `a backup made ${formatDueDate(pending.exportedOn, today)}`
                  : "this backup"
              }. This can't be undone. Export first if you want to keep a copy.`
            : ""
        }
        confirmLabel="Replace my data"
        onConfirm={confirmImport}
      />
    </div>
  );
}
