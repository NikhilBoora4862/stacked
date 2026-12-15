import { MAX_STATEMENT_BYTES, readStatement, type ColumnMapping, type StatementResult } from "./statement";

/*
 * The work the statement worker does, as plain functions, so the worker
 * (lib/statement.worker.ts) and the fallback without one
 * (lib/statement-client.ts) run the same code. Nothing here sends
 * anything anywhere: files are read with the browser's own File API.
 */

export interface FileJob {
  file: Blob & { name?: string };
  /** For a file that came back "needs-mapping": the columns chosen. */
  mapping?: ColumnMapping;
}

export type FileResult = StatementResult & { name: string };

export async function readStatementFile({ file, mapping }: FileJob): Promise<FileResult> {
  const name = file.name ?? "statement.csv";
  if (file.size > MAX_STATEMENT_BYTES) {
    return { status: "error", name, error: "That file is over 10 MB. Export a shorter date range and try again." };
  }
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { status: "error", name, error: "That file couldn't be opened." };
  }
  if (text.includes("\u0000")) {
    return { status: "error", name, error: "That file isn't a CSV. Export the statement as CSV and try again." };
  }
  return { ...readStatement(text, mapping), name };
}
