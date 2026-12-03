import { formatCents, formatSignedCents } from "./format";

/*
 * Money split for display: "$1,740" and "15" so big amounts can show their
 * cents smaller and raised. Integer cents in, strings out.
 */

export interface MoneyParts {
  /** "−" (U+2212) for a negative signed amount, otherwise "". */
  sign: string;
  /** Currency and whole dollars: "$1,740". */
  whole: string;
  /** Always two digits: "15", "05", "00". */
  cents: string;
  /** The whole thing, as formatCents / formatSignedCents prints it. */
  text: string;
}

export function moneyParts(
  cents: number,
  { signed = false }: { signed?: boolean } = {},
): MoneyParts {
  const text = signed ? formatSignedCents(cents) : formatCents(cents);
  const negative = text.startsWith("−") || text.startsWith("-");
  const body = negative ? text.slice(1) : text;
  const dot = body.lastIndexOf(".");
  return {
    sign: negative ? "−" : "",
    whole: body.slice(0, dot),
    cents: body.slice(dot + 1),
    text,
  };
}
