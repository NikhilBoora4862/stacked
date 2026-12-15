import { readStatementFile, type FileJob, type FileResult } from "./statement-jobs";
import type { WorkerRequest, WorkerResponse } from "./statement.worker";

/*
 * The page's side of the statement worker: post files, await results. One
 * worker, started on first use and kept for the visit. Where workers
 * aren't available (an old browser, a test) the same code runs here
 * instead, in small pieces with a pause between files.
 */

let worker: Worker | null | undefined;
let nextId = 1;
const waiting = new Map<number, { resolve: (r: WorkerResponse) => void; reject: (e: Error) => void }>();

function startWorker(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker === "undefined") return (worker = null);
  try {
    worker = new Worker(new URL("./statement.worker.ts", import.meta.url), { type: "module", name: "statement" });
  } catch {
    return (worker = null);
  }
  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const entry = waiting.get(event.data.id);
    if (!entry) return;
    waiting.delete(event.data.id);
    entry.resolve(event.data);
  };
  worker.onerror = (event) => {
    // A worker that fails to start: answer everything waiting with the
    // error and fall back to the page for the next request.
    event.preventDefault?.();
    for (const [, entry] of waiting) entry.reject(new Error("The statement reader stopped."));
    waiting.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function ask(request: Omit<WorkerRequest, "id">): Promise<WorkerResponse> | null {
  const w = startWorker();
  if (!w) return null;
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    w.postMessage({ ...request, id });
  });
}

const pause = () => new Promise((r) => setTimeout(r, 0));

/** Reads each file, in order. Files over 10 MB come back as errors. */
export async function readStatements(jobs: FileJob[]): Promise<FileResult[]> {
  const pending = ask({ type: "read", jobs });
  if (pending) {
    try {
      const response = await pending;
      if (response.type === "read") return response.results;
      throw new Error(response.error);
    } catch {
      // Fall through to reading here.
    }
  }
  const results: FileResult[] = [];
  for (const job of jobs) {
    results.push(await readStatementFile(job));
    await pause();
  }
  return results;
}
