"use client";

import { DownloadIcon, Trash2Icon, UploadIcon } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { AddToCalendar } from "@/components/add-to-calendar";
import { FeedbackLink } from "@/components/feedback-link";
import { importWithUndo } from "@/components/plan-actions";
import { ConfirmDialog } from "@/components/plans/confirm-dialog";
import { useSyncsHere } from "@/components/sync/sync-store";
import { Button, buttonVariants } from "@/components/ui/button";
import { MorphingText } from "@/components/ui/text-morph";
import type { BackupData } from "@/lib/backup";
import { downloadFile } from "@/lib/download";
import { lastBackupText, readLastBackup, saveLastBackup } from "@/lib/last-backup";
import { isDemoMode } from "@/lib/db";
import { todayISO } from "@/lib/format";
import {
  EXPORT_FAILED,
  FILE_READ_FAILED,
  IMPORT_FAILED,
  IMPORT_READ_FAILED,
  IMPORT_SYNCS,
} from "@/lib/messages";
import { readAllData } from "@/lib/repo";
import { cn } from "@/lib/utils";
import { useTransactionCount } from "@/lib/hooks";
import { deleteTransactionsWithUndo } from "@/components/statement-actions";

type Pending = {
  data: BackupData;
  current: BackupData;
  /** Worked out when the file is read: what's replaced, and the note. */
  confirmation: { text: string; note: string | null };
  /** "2 plans and a pay schedule": for the message once it's imported. */
  summary: string;
};

/** The backup tools (building and checking files) load when first used. */
const backupTools = () => import("@/lib/backup");

export function DataView() {
  // The one place this page reads the clock; everything below gets it as a prop.
  const [today] = useState(() => todayISO());
  const [demo] = useState(() => isDemoMode());
  const synced = useSyncsHere();
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const transactionCount = useTransactionCount();
  const [lastBackup, setLastBackup] = useState(() => readLastBackup());
  const fileInput = useRef<HTMLInputElement>(null);

  async function handleExport() {
    setMessage(null);
    try {
      const { backupFileName, buildBackupFile, serializeBackup, summarize } =
        await backupTools();
      const data = await readAllData();
      const json = serializeBackup(
        buildBackupFile(data, new Date().toISOString()),
      );
      downloadFile(backupFileName(today), json, "application/json");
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
    let tools: Awaited<ReturnType<typeof backupTools>>;
    try {
      tools = await backupTools();
    } catch {
      setMessage({ tone: "error", text: FILE_READ_FAILED });
      return;
    }
    if (file.size > tools.MAX_BACKUP_BYTES) {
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
    const result = tools.parseBackup(raw);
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
      confirmation: tools.importConfirmation(
        current,
        result.data,
        result.summary.exportedOn,
        today,
      ),
      summary: tools.summarize(result.data),
    });
  }

  async function confirmImport() {
    if (!pending) return;
    const { data, current, summary } = pending;
    setPending(null);
    try {
      await importWithUndo(data, current);
      setMessage({ tone: "ok", text: `Imported ${summary}.` });
    } catch {
      setMessage({ tone: "error", text: IMPORT_FAILED });
    }
  }

  async function deleteTransactions() {
    setConfirmDelete(false);
    setMessage(null);
    try {
      await deleteTransactionsWithUndo();
    } catch {
      setMessage({ tone: "error", text: "Couldn't delete the imported transactions. Nothing was changed." });
    }
  }

  const confirmation = pending?.confirmation ?? null;
  const imported = transactionCount ?? 0;

  // Tablet and up: export and import side by side, buttons lined up.
  return (
    <div className="mx-auto max-w-5xl space-y-6 lg:space-y-8">
      <div className="max-w-2xl">
        <p className="text-sm text-muted">
          {synced
            ? "Everything is stored in this browser. Your account has an encrypted copy of all but your imported statements. Export a backup to keep a copy of your own."
            : "Everything is stored only in this browser. Export a backup to move it to another device or keep a copy."}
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
            schedule, subscriptions and imported statements.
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

        <section
          aria-labelledby="statements"
          className="surface flex flex-col p-5 md:col-span-2 lg:p-[22px]"
        >
          <h2 id="statements" className="text-[17px] font-bold">
            Imported statements
          </h2>
          <p className="mt-1 text-sm text-muted">
            {imported > 0
              ? `${imported.toLocaleString("en-US")} ${imported === 1 ? "transaction" : "transactions"} from bank and card statements, read in this browser and stored only here.`
              : "Import a CSV statement from your bank or card to find subscriptions you aren't tracking. It's read in this browser; nothing is uploaded."}
          </p>
          <div className="mt-auto flex flex-col gap-3 pt-4 md:flex-row">
            <Link
              href="/import"
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full md:w-auto")}
            >
              <UploadIcon strokeWidth={1.8} /> Import a statement
            </Link>
            <Button
              size="lg"
              variant="outline"
              className="w-full md:w-auto"
              onClick={() => setConfirmDelete(true)}
              disabled={imported === 0}
            >
              <Trash2Icon strokeWidth={1.8} /> Delete imported transactions
            </Button>
          </div>
        </section>

        <section
          aria-labelledby="calendar-file"
          className="surface flex flex-col p-5 md:col-span-2 lg:p-[22px]"
        >
          <h2 id="calendar-file" className="text-[17px] font-bold">
            Calendar
          </h2>
          <p className="mt-1 text-sm text-muted">
            Downloads a calendar file (.ics) with every unpaid payment and the
            next year of subscription renewals, loan payments and bills, each with a reminder the day
            before. It&apos;s made on this device; nothing is sent anywhere.
          </p>
          <AddToCalendar className="pt-4" buttonClassName="w-full md:w-auto" />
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
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete imported transactions?"
        description={`All ${imported.toLocaleString("en-US")} imported ${imported === 1 ? "transaction" : "transactions"} will be deleted from this browser. Your plans, subscriptions and anything you marked normal stay. You can undo it for a few seconds afterwards.`}
        confirmLabel="Delete transactions"
        onConfirm={deleteTransactions}
      />

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title="Replace your data?"
        description={confirmation?.text ?? ""}
        note={
          [confirmation?.note, synced && IMPORT_SYNCS].filter(Boolean).join(" ") || null
        }
        confirmLabel="Replace my data"
        onConfirm={confirmImport}
      />
    </div>
  );
}
