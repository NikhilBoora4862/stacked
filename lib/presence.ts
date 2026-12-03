/*
 * Keeping a removed item on screen for a moment so it can collapse instead
 * of vanishing (a paid row leaving Coming up). Pure: the hook that times
 * it is components/use-presence.ts.
 */

export interface Present<T> {
  key: string;
  item: T;
  /** Gone from the data; shown collapsing until it's dropped. */
  leaving: boolean;
}

/**
 * The next list to show: every current item, in order, plus items that
 * were on screen and have just gone, each kept after the item it followed
 * (or first, if it led). Items already leaving stay leaving; one that comes
 * back is current again.
 */
export function mergePresence<T>(
  shown: readonly Present<T>[],
  next: readonly T[],
  keyOf: (item: T) => string,
): Present<T>[] {
  const nextKeys = new Set(next.map(keyOf));
  const result: Present<T>[] = next.map((item) => ({
    key: keyOf(item),
    item,
    leaving: false,
  }));
  let anchor: string | null = null;
  for (const entry of shown) {
    if (nextKeys.has(entry.key)) {
      anchor = entry.key;
      continue;
    }
    const at =
      anchor === null ? 0 : result.findIndex((e) => e.key === anchor) + 1;
    result.splice(at, 0, { ...entry, leaving: true });
    anchor = entry.key;
  }
  return result;
}

/** Drops the items that have finished leaving. */
export function dropLeaving<T>(shown: readonly Present<T>[]): Present<T>[] {
  return shown.filter((e) => !e.leaving);
}
