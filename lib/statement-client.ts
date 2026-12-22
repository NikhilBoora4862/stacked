import type { FileJob, FileResult } from "./statement-jobs";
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

/** In its own function, in the form the bundler looks for, so it bundles the worker. */
function createWorker(): Worker {
  return new Worker(new URL("./statement.worker.ts", import.meta.url));
}

function startWorker(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker === "undefined") return (worker = null);
  try {
    worker = createWorker();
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

/** Starts the worker ahead of time (the import page does, when idle), so reading a file loads nothing. */
export function warmStatementReader(): void {
  startWorker();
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
  // The reader loads here only when there's no worker to run it.
  const { readStatementFile } = await import("./statement-jobs");
  const results: FileResult[] = [];
  for (const job of jobs) {
    results.push(await readStatementFile(job));
    await pause();
  }
  return results;
}
