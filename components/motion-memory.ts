/**
 * The value each keyed number last settled on, for this browser tab. Lets a
 * total animate from its old value when you come back to it after changing
 * something on another page. Nothing is remembered across reloads.
 */
const remembered = new Map<string, number>();

export function recallValue(key: string | undefined): number | undefined {
  return key ? remembered.get(key) : undefined;
}

export function rememberValue(key: string | undefined, value: number) {
  if (key) remembered.set(key, value);
}
