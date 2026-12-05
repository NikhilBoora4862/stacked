"use client";

import { DownloadIcon, UploadIcon } from "lucide-react";
import { useRef, useState } from "react";
import { FeedbackLink } from "@/components/feedback-link";
import { importWithUndo } from "@/components/plan-actions";
import { ConfirmDialog } from "@/components/plans/confirm-dialog";
import { Button } from "@/components/ui/button";
import { MorphingText } from "@/components/ui/text-morph";
import {
  backupFileName,
  buildBackupFile,
  MAX_BACKUP_BYTES,
  parseBackup,
  serializeBackup,
  summarize,
  type BackupData,
} from "@/lib/backup";
import { lastBackupText, readLastBackup, saveLastBackup } from "@/lib/last-backup";
import { isDemoMode } from "@/lib/db";
import { formatDueDate, todayISO } from "@/lib/format";
import {
  EXPORT_FAILED,
  FILE_READ_FAILED,
  IMPORT_FAILED,
  IMPORT_READ_FAILED,
} from "@/lib/messages";
import { readAllData } from "@/lib/repo";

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
  const [lastBackup, setLastBackup] = useState(() => readLastBackup());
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
      saveLastBackup(today);
      setLastBackup(today);
      setMessage({ tone: "ok", text: `Exported ${summarize(data)}.` });
    } catch {
      setMessage({ tone: "error", text: EXPORT_FAILED });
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
    let raw: string;
    try {
      raw = await file.text();
    } catch {
      setMessage({ tone: "error", text: FILE_READ_FAILED });
      return;
    }
    const result = parseBackup(raw);
    if (!result.ok) {
      setMessage({ tone: "error", text: result.error });
      return;
    }
    let current: BackupData;
    try {
      current = await readAllData();
    } catch {
      setMessage({ tone: "error", text: IMPORT_READ_FAILED });
      return;
    }
    setPending({
      data: result.data,
      current,
      exportedOn: result.summary.exportedOn,
    });
  }

  async function confirmImport() {
    if (!pending) return;
    const { data, current } = pending;
    setPending(null);
    try {
      await importWithUndo(data, current);
      setMessage({ tone: "ok", text: `Imported ${summarize(data)}.` });
    } catch {
      setMessage({ tone: "error", text: IMPORT_FAILED });
    }
  }

  const hasCurrent =
    pending &&
    (pending.current.plans.length > 0 ||
      (pending.current.subscriptions?.length ?? 0) > 0 ||
      pending.current.paySchedule);

  // Tablet and up: export and import side by side, buttons lined up.
  return (
    <div className="mx-auto max-w-5xl space-y-6 lg:space-y-8">
      <div className="max-w-2xl">
        <p className="text-sm text-muted">
          Everything is stored only in this browser. Export a backup to move it
          to another device or keep a copy.
        </p>
      </div>

      {demo && (
        <p className="rounded-lg bg-surface-2 px-5 py-3 text-sm">
          Exit sample data to export or import your data.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="export" className="surface flex flex-col p-5 lg:p-[22px]">
          <h2 id="export" className="text-[17px] font-bold">
            Export
          </h2>
          <p className="mt-1 text-sm text-muted">
            Downloads a JSON file of your plans, payment statuses, pay
            schedule and subscriptions.
          </p>
          <div className="mt-auto pt-4">
            <Button
              size="lg"
              className="w-full"
              onClick={handleExport}
              disabled={demo}
            >
              <DownloadIcon strokeWidth={1.8} /> Export my data
            </Button>
            {/* Morphs to "today" when an export is made. */}
            <MorphingText
              text={lastBackupText(lastBackup, today)}
              className="mt-2 block text-center text-[13px] text-muted"
            />
          </div>
        </section>

        <section aria-labelledby="import" className="surface flex flex-col p-5 lg:p-[22px]">
          <h2 id="import" className="text-[17px] font-bold">
            Import
          </h2>
          <p className="mt-1 text-sm text-muted">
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
          <div className="mt-auto pt-4">
            <Button
              variant="outline"
              size="lg"
              className="w-full"
              onClick={() => fileInput.current?.click()}
              disabled={demo}
            >
              <UploadIcon strokeWidth={1.8} /> Import a backup
            </Button>
          </div>
        </section>
      </div>

      {message && (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={
            message.tone === "error"
              ? "text-sm font-medium text-red"
              : "text-sm"
          }
        >
          {message.text}
        </p>
      )}

      <FeedbackLink />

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
              }. You can undo it for a few seconds afterwards; export first if you want to keep a copy.`
            : ""
        }
        confirmLabel="Replace my data"
        onConfirm={confirmImport}
      />
    </div>
  );
}
