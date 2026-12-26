"use client";

import { UploadIcon } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { LoadingSkeleton } from "@/components/browser-only";
import { useIdleOrNow, whenIdle } from "@/components/lazy";
import { navigateWithTransition } from "@/components/page-transitions";
import { changePaymentStatus } from "@/components/plan-actions";
import { dismissWithUndo } from "@/components/statement-actions";
import { showToast, showUndoToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useVisit } from "@/components/use-visit";
import { isDemoMode } from "@/lib/db";
import { todayISO } from "@/lib/format";
import { useDebts, useDismissedIds, usePlans, useSubscriptions, useTransactions } from "@/lib/hooks";
import type { DebtFormValues } from "@/lib/debt-form";
import { saveImportPlan } from "@/lib/import-draft";
import type { AnyFinding, FindingAction } from "@/lib/import-report";
import { saveLastImport } from "@/lib/last-import";
import { SAMPLE_STATEMENT_NAME, sampleStatementCsv } from "@/lib/sample-statement";
import { SAVE_FAILED } from "@/lib/messages";
import { addTransactions } from "@/lib/repo";
import type { ColumnMapping, MappingPreview, StatementTransaction } from "@/lib/statement";
import { fileResultText, importedText } from "@/lib/statement-text";
import { readStatements, warmStatementReader } from "@/lib/statement-client";
import type { SubscriptionFormValues } from "@/lib/subscription-form";
import { cn } from "@/lib/utils";
import { buildReport } from "@/lib/watchdog";
import { ColumnMappingStep } from "./column-mapping";
import { ImportReport } from "./import-report";

// Add to Subscriptions opens the same sheet as on Subscriptions, loaded
// when the browser is idle or when it's first opened.
const SubscriptionSheet = dynamic(
  () => import("@/components/subscriptions/subscription-sheets").then((m) => m.SubscriptionSheet),
  { ssr: false },
);
const DebtSheet = dynamic(() => import("@/components/loans/loan-sheets").then((m) => m.DebtSheet), {
  ssr: false,
});

const BANKS = "Chase, Bank of America, Capital One, Amex, Discover, Wells Fargo, Citi and Apple Card";

type Notes = { lines: string[]; errors: string[] };
type Queued = { file: File; preview: MappingPreview };
/** The sample statement, outside sample data: shown, never stored. */
type Sample = { transactions: StatementTransaction[]; dismissed: ReadonlySet<string> };

/**
 * Import a statement: drop or choose CSV files, pick columns for one no
 * bank layout matches, then the report of everything imported so far.
 * Files are read by a worker in this browser; nothing is sent anywhere.
 */
export function ImportView() {
  const router = useRouter();
  // The one place this page reads the clock.
  const [today] = useState(() => todayISO());
  const [demo] = useState(() => isDemoMode());
  const transactions = useTransactions();
  const subs = useSubscriptions();
  const plans = usePlans();
  const debts = useDebts();
  const dismissed = useDismissedIds();

  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [notes, setNotes] = useState<Notes | null>(null);
  const [queue, setQueue] = useState<Queued[]>([]);
  const [mappingError, setMappingError] = useState<string | null>(null);
  const [sample, setSample] = useState<Sample | null>(null);
  const [adding, setAdding] = useState<SubscriptionFormValues | null>(null);
  const loadSheet = useIdleOrNow(adding !== null);
  const [addingDebt, setAddingDebt] = useState<DebtFormValues | null>(null);
  const loadDebtSheet = useIdleOrNow(addingDebt !== null);
  // Opened again, the page has its report and notes, and both sheets closed.
  const { key } = useVisit();
  const [sheetsFor, setSheetsFor] = useState(key);
  if (key !== sheetsFor) {
    setSheetsFor(key);
    setAdding(null);
    setAddingDebt(null);
  }
  const fileInput = useRef<HTMLInputElement>(null);

  // The reader's code loads while the page is idle, so reading a
  // statement makes no request at all.
  useEffect(() => whenIdle(warmStatementReader), []);

  const report = useMemo(() => {
    if (!subs || !plans || !debts || !dismissed) return undefined;
    const source = sample ? sample.transactions : transactions;
    if (!source || source.length === 0) return null;
    return buildReport({
      transactions: source,
      subscriptions: subs,
      // The made-up statement isn't checked against real plans.
      plans: sample && !demo ? [] : plans,
      debts,
      dismissed: sample ? sample.dismissed : dismissed,
      today,
    });
  }, [sample, transactions, subs, plans, debts, dismissed, demo, today]);

  /** Stores what was read and says so. */
  async function store(read: StatementTransaction[], lines: string[]) {
    const result = await addTransactions(read, new Date().toISOString());
    saveLastImport(today);
    setSample(null);
    lines.push(importedText(result));
  }

  async function handleFiles(files: File[]) {
    if (files.length === 0 || busy) return;
    setBusy(true);
    setNotes(null);
    setMappingError(null);
    const lines: string[] = [];
    const errors: string[] = [];
    const queued: Queued[] = [];
    try {
      const results = await readStatements(files.map((file) => ({ file })));
      const read: StatementTransaction[] = [];
      results.forEach((r, i) => {
        if (r.status === "ok") {
          read.push(...r.transactions);
          lines.push(fileResultText(r.name, r.bank, r.summary));
        } else if (r.status === "needs-mapping") {
          queued.push({ file: files[i], preview: r.preview });
        } else {
          errors.push(files.length > 1 ? `${r.name}: ${r.error}` : r.error);
        }
      });
      if (read.length > 0) await store(read, lines);
    } catch {
      errors.push(SAVE_FAILED);
    } finally {
      setNotes({ lines, errors });
      setQueue(queued);
      setBusy(false);
    }
  }

  async function readMapped(mapping: ColumnMapping) {
    const current = queue[0];
    if (!current) return;
    setBusy(true);
    setMappingError(null);
    try {
      const [r] = await readStatements([{ file: current.file, mapping }]);
      if (r.status !== "ok") {
        setMappingError(r.status === "error" ? r.error : "Those columns didn't work. Try others.");
        return;
      }
      const lines = [fileResultText(r.name, null, r.summary)];
      await store(r.transactions, lines);
      setNotes((n) => ({ lines: [...(n?.lines ?? []), ...lines], errors: n?.errors ?? [] }));
      setQueue((q) => q.slice(1));
    } catch {
      setMappingError(SAVE_FAILED);
    } finally {
      setBusy(false);
    }
  }

  async function trySample() {
    const csv = sampleStatementCsv(today, demo ? (plans ?? []) : []);
    const file = new File([csv], SAMPLE_STATEMENT_NAME, { type: "text/csv" });
    // With sample data on, it's imported like any statement (into the
    // sample data). Otherwise it's only shown, so made-up charges never
    // mix with yours.
    if (demo) return handleFiles([file]);
    setBusy(true);
    setNotes(null);
    try {
      const [r] = await readStatements([{ file }]);
      if (r.status === "ok") {
        setSample({ transactions: r.transactions, dismissed: new Set() });
        setNotes({ lines: [fileResultText("Sample statement", null, r.summary)], errors: [] });
      }
    } finally {
      setBusy(false);
    }
  }

  async function onAction(action: FindingAction) {
    try {
      if (action.kind === "add-subscription") setAdding(action.values);
      else if (action.kind === "add-loan" || action.kind === "add-card") setAddingDebt(action.values);
      else if (action.kind === "add-plan") {
        saveImportPlan(action.values);
        navigateWithTransition("/plans/new?from=import", router);
      } else await changePaymentStatus(action.planId, action.index, "paid");
    } catch {
      showToast(SAVE_FAILED);
    }
  }

  async function onNormal(f: AnyFinding) {
    if (sample) {
      setSample({ ...sample, dismissed: new Set([...sample.dismissed, f.id]) });
      showUndoToast(`${f.title}: marked normal`, async () =>
        setSample((s) => (s ? { ...s, dismissed: new Set([...s.dismissed].filter((id) => id !== f.id)) } : s)),
      );
      return;
    }
    try {
      await dismissWithUndo(f.id, f.title);
    } catch {
      showToast(SAVE_FAILED);
    }
  }

  if (report === undefined || transactions === undefined) return <LoadingSkeleton />;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 lg:gap-6">
      <p className="max-w-2xl text-sm text-muted">
        Import a CSV statement from your bank or card to find subscriptions
        you aren&apos;t tracking, price rises, free trials that turned into
        charges, fees, Buy Now, Pay Later payments, and loans and cards you
        pay.
      </p>

      <section aria-labelledby="drop-title" className="surface p-5 lg:p-[22px]">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!over) setOver(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            void handleFiles([...e.dataTransfer.files]);
          }}
          className={cn(
            "flex flex-col items-center rounded-lg border-2 border-dashed px-5 py-9 text-center transition-colors duration-(--motion-fast) ease-motion",
            over ? "border-amber-text bg-amber-bg" : "border-line-2",
          )}
        >
          <h2 id="drop-title" className="text-[17px] font-bold">
            <span className="pointer-coarse:hidden">Drop CSV statements here</span>
            <span className="hidden pointer-coarse:inline">Choose CSV statements</span>
          </h2>
          <p className="mt-1 max-w-md text-sm">
            Your statement is read in this browser. Nothing is uploaded.
          </p>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,text/csv"
            multiple
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = ""; // let the same file be picked again
              void handleFiles(files);
            }}
          />
          <Button size="lg" className="mt-4 w-full md:w-auto" onClick={() => fileInput.current?.click()} disabled={busy}>
            <UploadIcon strokeWidth={1.8} /> {busy ? "Reading…" : "Choose files"}
          </Button>
          <p className="mt-3 max-w-lg text-[13px] text-muted">
            {BANKS} files are read as they are; for any other bank you pick
            the columns. Up to 10 MB a file.
          </p>
        </div>
        <div className="mt-4 flex flex-col items-center gap-1 md:flex-row md:gap-3">
          <Button variant="outline" size="lg" className="w-full md:w-auto" onClick={trySample} disabled={busy}>
            Try with a sample statement
          </Button>
          <p className="text-[13px] text-muted">
            {demo ? "Imported into the sample data." : "Made up, and not saved."}
          </p>
        </div>
      </section>

      <div aria-live="polite" className="empty:hidden">
        {notes && (notes.lines.length > 0 || notes.errors.length > 0) && (
          <div className="space-y-1 text-sm">
            {notes.lines.map((l, i) => (
              <p key={i}>{l}</p>
            ))}
            {notes.errors.map((l, i) => (
              <p key={i} className="font-medium text-red">
                {l}
              </p>
            ))}
          </div>
        )}
      </div>

      {queue[0] && (
        <ColumnMappingStep
          key={queue[0].file.name + queue.length}
          name={queue[0].file.name}
          preview={queue[0].preview}
          busy={busy}
          error={mappingError}
          onRead={readMapped}
          onSkip={() => {
            setMappingError(null);
            setQueue((q) => q.slice(1));
          }}
        />
      )}

      {report && (
        <ImportReport report={report} today={today} sample={sample !== null} onAction={onAction} onNormal={onNormal} />
      )}

      {transactions.length > 0 && !sample && (
        <p className="text-[13px] text-muted">
          {transactions.length.toLocaleString("en-US")} imported{" "}
          {transactions.length === 1 ? "transaction is" : "transactions are"} stored
          only in this browser. You can delete them in{" "}
          <Link href="/data" className="font-semibold text-ink underline underline-offset-4 hover:text-amber-text">
            Your data
          </Link>
          .
        </p>
      )}

      <Fragment key={key}>
        {loadDebtSheet && (
          <DebtSheet
            open={addingDebt !== null}
            onOpenChange={(open) => !open && setAddingDebt(null)}
            editing={null}
            initialValues={addingDebt ?? undefined}
            today={today}
          />
        )}
        {loadSheet && (
          <SubscriptionSheet
            open={adding !== null}
            onOpenChange={(open) => !open && setAdding(null)}
            editing={null}
            initialValues={adding ?? undefined}
            today={today}
          />
        )}
      </Fragment>
    </div>
  );
}
