/// <reference lib="webworker" />
import { readStatementFile, type FileJob, type FileResult } from "./statement-jobs";

/*
 * Reads statements off the main thread, so a 10,000-row file never holds
 * up the page. Started by lib/statement-client.ts with
 * `new Worker(new URL("./statement.worker.ts", import.meta.url))`. It has
 * no network code: it reads the files it's handed and posts the results
 * back.
 */

export type WorkerRequest = { id: number; type: "read"; jobs: FileJob[] };

export type WorkerResponse =
  | { id: number; type: "read"; results: FileResult[] }
  | { id: number; type: "error"; error: string };

declare const self: DedicatedWorkerGlobalScope;

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, jobs } = event.data;
  try {
    const results: FileResult[] = [];
    for (const job of jobs) results.push(await readStatementFile(job));
    self.postMessage({ id, type: "read", results } satisfies WorkerResponse);
  } catch (e) {
    self.postMessage({ id, type: "error", error: e instanceof Error ? e.message : String(e) } satisfies WorkerResponse);
  }
};
