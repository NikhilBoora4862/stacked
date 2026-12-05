import { applyPending, isReflected, type PendingChange, type RawPlanData } from "./optimistic";

/*
 * The pending changes (lib/optimistic.ts) the plan hooks lay over
 * IndexedDB. A tiny external store: withPending() shows a change at once
 * and runs its write; a failed write drops it again (the rollback) and
 * rethrows, so the caller's error message still shows. A successful one
 * stays until a fresh read shows it (prune), or SETTLE_MS at most.
 */

interface Entry {
  id: number;
  change: PendingChange;
  committed: boolean;
}

/** The longest a written change waits for the live query before it's let go. */
export const SETTLE_MS = 2000;

let entries: readonly Entry[] = [];
let changes: readonly PendingChange[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function set(next: readonly Entry[]) {
  entries = next;
  changes = next.map((e) => e.change);
  for (const listener of listeners) listener();
}

export function subscribePending(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The pending changes, oldest first. Stable between updates. */
export function pendingChanges(): readonly PendingChange[] {
  return changes;
}

const remove = (id: number) => {
  if (entries.some((e) => e.id === id)) set(entries.filter((e) => e.id !== id));
};

/**
 * Shows `change` now, then runs `write`. Resolves with the write's result;
 * on failure the change is rolled back and the error rethrown.
 */
export async function withPending<T>(change: PendingChange, write: () => Promise<T>): Promise<T> {
  const id = nextId++;
  set([...entries, { id, change, committed: false }]);
  try {
    const result = await write();
    set(entries.map((e) => (e.id === id ? { ...e, committed: true } : e)));
    setTimeout(() => remove(id), SETTLE_MS);
    return result;
  } catch (error) {
    remove(id);
    throw error;
  }
}

/**
 * Lets go of written changes that `raw` (a fresh read, for one plan or for
 * all of them) already shows. Called by the hooks after each read.
 */
export function prunePending(raw: RawPlanData, scope: string | null = null) {
  const next = entries.filter((e) => !(e.committed && isReflected(e.change, raw, scope)));
  if (next.length !== entries.length) set(next);
}

export { applyPending };

/** For tests: back to no pending changes. */
export function resetPending() {
  set([]);
}
