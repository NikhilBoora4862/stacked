import type { StackedDB } from "./db";
import { type ProblemKind, type Remote, sync, SyncProblem } from "./sync-engine";
import {
  forgetKey,
  type HeldKey,
  noteEdits,
  readAgain,
  readState,
  rememberKey,
  StoppedError,
  stopSync,
} from "./sync-local";
import type { SyncStatus } from "./sync-text";

/*
 * When to sync: on opening, on signing in, on coming back to the page or
 * back online, and a few seconds after an edit. It holds the data key while
 * the page is open. The browser's side of it is components/sync/start-sync.ts.
 */

export interface RunnerEnv {
  /** The person's own data. Never the sample data's database. */
  db: StackedDB;
  /** Who's signed in, if anyone. */
  userId(): string | null;
  connect(userId: string): Promise<Remote>;
  /** Sample data is on screen: everything waits. */
  paused(): boolean;
  visible(): boolean;
  /** Runs the work alone, across every open tab. */
  alone(work: () => Promise<void>): Promise<void>;
  publish(status: SyncStatus): void;
  /** Whether this device syncs, for the next time a page opens. */
  mark(syncs: boolean): void;
  now?: () => number;
}

/** After an edit: how soon its time is noted, and how soon it's sent. */
export const NOTE_DELAY = 400;
export const SYNC_DELAY = 3_000;
/** Switching back and forth between windows doesn't sync every time. */
export const WAKE_GAP = 10_000;
/** Trying again by itself, less and less often. */
export const RETRY_DELAYS = [30_000, 60_000, 120_000, 300_000];

const RETRIED: ReadonlySet<ProblemKind> = new Set(["offline", "busy", "failed"]);

type Timer = "load" | "note" | "sync" | "retry";

export class SyncRunner {
  private key: HeldKey | null = null;
  private running: Promise<void> | null = null;
  private again = false;
  private syncing = false;
  private problem: ProblemKind | null = null;
  private failures = 0;
  private finishedAt = -Infinity;
  private reread = false;
  private timers: Partial<Record<Timer, ReturnType<typeof setTimeout>>> = {};
  private readonly now: () => number;

  constructor(private readonly env: RunnerEnv) {
    this.now = env.now ?? Date.now;
  }

  /** Finds out where this device stands: on opening, and whenever who's signed in changes. */
  async load(): Promise<void> {
    const { db, mark } = this.env;
    const state = await readState(db);
    mark(!!state);
    const userId = this.env.userId();
    if (!state || state.userId !== userId) {
      // Signed out: the key goes, from memory and from this device.
      this.key = null;
      this.clear("sync");
      this.clear("retry");
      await forgetKey(db);
    } else {
      if (this.key?.userId !== userId || this.key.keyId !== state.keyId) {
        this.key = state.dataKey ? { userId, keyId: state.keyId, dataKey: state.dataKey } : null;
      }
      // Once each time the app opens, in case this version can read more.
      if (this.key && state.unreadable > 0 && !this.reread) await readAgain(db);
      this.reread = true;
    }
    await this.publish();
  }

  /** The passphrase or recovery key worked, and this device has joined: sync. */
  async unlocked(key: HeldKey, remember: boolean): Promise<void> {
    if (remember) await rememberKey(this.env.db, key);
    else await forgetKey(this.env.db);
    this.key = key;
    this.env.mark(true);
    await this.syncNow();
  }

  /** Another tab may have joined, left, or been unlocked. */
  stateChanged(): void {
    this.after("load", NOTE_DELAY, () => void this.load().catch(() => {}));
  }

  /** Something was saved on this device, here or in another tab. */
  edited(): void {
    this.after("note", NOTE_DELAY, () => void this.note());
  }

  /** The page is on screen again. */
  woke(): void {
    if (this.now() - this.finishedAt >= WAKE_GAP) void this.syncNow();
  }

  /** The page is about to go: send now what was waiting to be. */
  async leaving(): Promise<void> {
    if (this.timers.note) await this.note();
    if (this.timers.sync) await this.syncNow();
  }

  /** Never throws: what went wrong is in the status. */
  syncNow(): Promise<void> {
    this.clear("sync");
    this.clear("retry");
    this.again = true;
    this.running ??= this.run().finally(() => (this.running = null));
    return this.running;
  }

  private async run(): Promise<void> {
    while (this.again) {
      this.again = false;
      await this.once();
    }
  }

  private async once(): Promise<void> {
    const { env, key } = this;
    if (!key || env.paused() || env.userId() !== key.userId) return;
    this.syncing = true;
    await this.publish();
    try {
      const remote = await env.connect(key.userId);
      await env.alone(() => sync({ db: env.db, remote, key, now: this.now }));
      this.problem = null;
      this.failures = 0;
    } catch (error) {
      if (error instanceof StoppedError) {
        // Signed out, or set up again, while it ran: see where that leaves us.
        this.syncing = false;
        return this.load();
      }
      this.problem = error instanceof SyncProblem ? error.kind : "failed";
    }
    this.syncing = false;
    this.finishedAt = this.now();
    if (this.problem === "key-changed") {
      // The copy this device synced with is gone. Its data stays.
      if (this.key === key) this.key = null;
      await stopSync(env.db).catch(() => {});
      env.mark(false);
    } else if (this.problem && RETRIED.has(this.problem)) {
      const delay = RETRY_DELAYS[Math.min(this.failures++, RETRY_DELAYS.length - 1)];
      // Hidden pages wait until they're looked at (woke).
      this.after("retry", delay, () => env.visible() && void this.syncNow());
    }
    await this.publish();
  }

  private async note(): Promise<void> {
    this.clear("note");
    const edits = await noteEdits(this.env.db, this.now()).catch(() => 0);
    if (edits > 0) this.after("sync", SYNC_DELAY, () => void this.syncNow());
  }

  private async publish(): Promise<void> {
    const state = await readState(this.env.db).catch(() => undefined);
    const userId = this.env.userId();
    this.env.publish(
      state === undefined || state.userId !== userId
        ? {
            phase: "off",
            problem: this.problem === "key-changed" ? "key-changed" : null,
            ...(state && userId && { foreign: true }),
          }
        : !this.key
          ? { phase: "locked" }
          : {
              phase: "on",
              syncing: this.syncing,
              problem: this.problem,
              syncedAt: state.syncedAt,
              unreadable: state.unreadable > 0,
            },
    );
  }

  private after(name: Timer, delay: number, work: () => void): void {
    this.clear(name);
    this.timers[name] = setTimeout(() => {
      this.timers[name] = undefined;
      work();
    }, delay);
  }

  private clear(name: Timer): void {
    clearTimeout(this.timers[name]);
    this.timers[name] = undefined;
  }
}
