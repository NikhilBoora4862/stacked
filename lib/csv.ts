/*
 * A CSV reader that follows RFC 4180, written by hand (no dependency):
 * fields in double quotes may hold commas, line breaks and doubled quotes
 * (""), lines end in CRLF, LF or a lone CR, and a UTF-8 byte order mark at
 * the start is dropped. Pure: text in, rows of strings out.
 *
 * Where bank exports bend the RFC, it bends with them rather than failing:
 * blank lines are skipped, rows may have different lengths, text after a
 * closing quote is kept (`"abc"def` reads as `abcdef`), a quote inside an
 * unquoted field is an ordinary character, and a quoted field left open at
 * the end of the file runs to the end.
 */

const BOM = "﻿";

export interface ParseCsvOptions {
  /** Field separator, one character. Default ",". */
  delimiter?: string;
  /** Stop after this many rows (a preview). Default: every row. */
  maxRows?: number;
}

export function parseCsv(input: string, options: ParseCsvOptions = {}): string[][] {
  const delimiter = options.delimiter ?? ",";
  if (delimiter.length !== 1 || delimiter === '"' || delimiter === "\n" || delimiter === "\r") {
    throw new Error("The delimiter must be one character other than a quote or a line break.");
  }
  const maxRows = options.maxRows ?? Infinity;
  const text = input.startsWith(BOM) ? input.slice(1) : input;
  const n = text.length;
  const rows: string[][] = [];
  let row: string[] = [];
  let i = 0;

  const endRow = () => {
    // A blank line is one empty field: skip it.
    if (!(row.length === 1 && row[0] === "")) rows.push(row);
    row = [];
  };

  while (i < n && rows.length < maxRows) {
    let field = "";
    if (text[i] === '"') {
      // Quoted field: read to the closing quote, turning "" into ".
      i++;
      for (;;) {
        const q = text.indexOf('"', i);
        if (q === -1) {
          field += text.slice(i);
          i = n;
          break;
        }
        field += text.slice(i, q);
        if (text[q + 1] === '"') {
          field += '"';
          i = q + 2;
        } else {
          i = q + 1;
          break;
        }
      }
      // Anything between the closing quote and the next separator is kept.
      const start = i;
      while (i < n && text[i] !== delimiter && text[i] !== "\n" && text[i] !== "\r") i++;
      field += text.slice(start, i);
    } else {
      const start = i;
      while (i < n && text[i] !== delimiter && text[i] !== "\n" && text[i] !== "\r") i++;
      field = text.slice(start, i);
    }
    row.push(field);

    if (i >= n) {
      endRow();
      break;
    }
    const c = text[i];
    if (c === delimiter) {
      i++;
      // A separator at the very end of the text leaves one empty last field.
      if (i >= n) {
        row.push("");
        endRow();
      }
    } else {
      // CRLF, LF or a lone CR.
      i += c === "\r" && text[i + 1] === "\n" ? 2 : 1;
      endRow();
    }
  }
  return rows;
}

/**
 * Writes rows as CSV with CRLF line endings, quoting only the fields that
 * need it. The inverse of parseCsv, for fixtures and the sample statement.
 */
export function toCsv(rows: readonly (readonly string[])[]): string {
  return rows
    .map((r) => r.map((f) => (/[",\r\n]/.test(f) ? `"${f.replace(/"/g, '""')}"` : f)).join(","))
    .join("\r\n")
    .concat("\r\n");
}
