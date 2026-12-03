/*
 * Keyboard shortcut helpers. Pure: they take plain event-like objects so
 * they can be tested without a DOM.
 */

interface TargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  type?: string;
}

const TEXT_INPUT_TYPES = new Set([
  "text",
  "search",
  "email",
  "number",
  "password",
  "tel",
  "url",
  "date",
  "month",
  "week",
  "time",
  "datetime-local",
]);

/** True when keys typed at `target` are text (a field), not shortcuts. */
export function isTypingTarget(target: TargetLike | null | undefined): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName?.toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") return TEXT_INPUT_TYPES.has((target.type ?? "text").toLowerCase());
  return false;
}

interface KeyLike {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

/** Cmd+K on a Mac, Ctrl+K elsewhere (either is accepted). */
export function isPaletteShortcut(e: KeyLike): boolean {
  return e.key.toLowerCase() === "k" && (!!e.metaKey || !!e.ctrlKey) && !e.altKey;
}

/** Cmd/Ctrl+Z without Shift: undo. */
export function isUndoShortcut(e: KeyLike): boolean {
  return e.key.toLowerCase() === "z" && (!!e.metaKey || !!e.ctrlKey) && !e.shiftKey && !e.altKey;
}

/** A bare key (no Cmd, Ctrl or Alt): "n" for Add plan, "?" for help. */
export function isBareKey(e: KeyLike, key: string): boolean {
  return e.key === key && !e.metaKey && !e.ctrlKey && !e.altKey;
}
