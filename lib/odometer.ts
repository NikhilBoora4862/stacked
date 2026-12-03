/*
 * Rolling digits, odometer style: which characters of a formatted amount
 * changed, so only those roll. Pure; components/rolling.tsx animates them.
 */

export interface RollingChar {
  /** Stable per place, counted from the right, so React keeps each slot. */
  key: string;
  /** The character to show once the roll settles. */
  char: string;
  /** The digit it rolls from, set only when this digit changed. */
  from?: string;
  /** "up" when the amount grew (new digits come from below). */
  direction?: "up" | "down";
}

const isDigit = (c: string | undefined) => c !== undefined && c >= "0" && c <= "9";

/** The number in a formatted amount, for the roll direction: "−$1,000.50" → -1000.5. */
export function amountValue(text: string): number {
  const negative = text.startsWith("−") || text.startsWith("-");
  const n = Number(text.replace(/[^\d.]/g, ""));
  return negative ? -n : n;
}

/**
 * `next` split into characters, each compared with the character in the same
 * place in `prev`, places matched from the right (cents with cents, ones with
 * ones). Only a digit that replaced a different digit rolls; added or removed
 * places just appear. Joining every `char` gives `next` exactly. Pass
 * `direction` when rolling one part of an amount (its cents) so it follows
 * the whole amount.
 */
export function rollingChars(
  prev: string | undefined,
  next: string,
  direction: "up" | "down" = prev === undefined ||
  amountValue(next) >= amountValue(prev)
    ? "up"
    : "down",
): RollingChar[] {
  const offset = next.length - (prev?.length ?? 0);
  return [...next].map((char, i) => {
    const old = prev === undefined ? undefined : prev[i - offset];
    const changed = isDigit(char) && isDigit(old) && old !== char;
    return {
      key: String(next.length - i),
      char,
      ...(changed ? { from: old, direction } : {}),
    };
  });
}
