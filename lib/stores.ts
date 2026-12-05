/*
 * Suggestions for the plan form's Store field (a combobox that also takes
 * any text): the stores you've already used, newest first, then common
 * places people use Buy Now, Pay Later. Names as plain text only. Pure.
 */

export const COMMON_STORES = [
  "Amazon",
  "Adidas",
  "Apple",
  "Best Buy",
  "Costco",
  "Etsy",
  "Foot Locker",
  "GameStop",
  "H&M",
  "IKEA",
  "Lululemon",
  "Macy's",
  "Nike",
  "Nordstrom",
  "Old Navy",
  "Sephora",
  "Shein",
  "StockX",
  "Target",
  "Ticketmaster",
  "Ulta Beauty",
  "Urban Outfitters",
  "Walmart",
  "Wayfair",
  "Zara",
] as const;

const fold = (s: string) => s.trim().toLocaleLowerCase("en-US");

/**
 * Up to `limit` stores matching `query`: names that start with it (or have
 * a word that does) before names that merely contain it, yours before the
 * common ones within each. Case-insensitive; a store is listed once, as you
 * first spelled it. Nothing for an empty query, and nothing that's exactly
 * what's already typed.
 */
export function storeSuggestions(query: string, yours: readonly string[], limit = 6): string[] {
  const q = fold(query);
  if (!q) return [];
  const seen = new Set<string>();
  const names: string[] = [];
  for (const name of [...yours, ...COMMON_STORES]) {
    const key = fold(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    names.push(name.trim());
  }
  const starts: string[] = [];
  const contains: string[] = [];
  for (const name of names) {
    const key = fold(name);
    if (key === q) continue;
    const words = key.replace(/'/g, "").split(/[\s&-]+/);
    if (key.startsWith(q) || words.some((w) => w.startsWith(q))) starts.push(name);
    else if (key.includes(q)) contains.push(name);
  }
  return [...starts, ...contains].slice(0, Math.max(0, limit));
}
