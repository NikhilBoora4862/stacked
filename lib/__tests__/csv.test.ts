import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "@/lib/csv";

describe("parseCsv", () => {
  it("reads plain rows", () => {
    expect(parseCsv("a,b,c\n1,2,3\n")).toEqual([
      ["a", "b", "c"],
      ["1", "2", "3"],
    ]);
  });

  it("accepts CRLF, LF and a lone CR, mixed", () => {
    expect(parseCsv("a,b\r\n1,2\n3,4\r5,6")).toEqual([
      ["a", "b"],
      ["1", "2"],
      ["3", "4"],
      ["5", "6"],
    ]);
  });

  it("reads quoted fields with commas, line breaks and doubled quotes", () => {
    const text = 'id,text\r\n1,"a, b"\r\n2,"line one\r\nline two"\r\n3,"say ""hi"""\r\n4,"lf\nonly"\r\n';
    expect(parseCsv(text)).toEqual([
      ["id", "text"],
      ["1", "a, b"],
      ["2", "line one\r\nline two"],
      ["3", 'say "hi"'],
      ["4", "lf\nonly"],
    ]);
  });

  it("drops a UTF-8 byte order mark, and only at the start", () => {
    expect(parseCsv("﻿Date,Amount\n1,2")).toEqual([
      ["Date", "Amount"],
      ["1", "2"],
    ]);
    expect(parseCsv('﻿"Date",x')[0][0]).toBe("Date");
    expect(parseCsv("a,﻿b")[0][1]).toBe("﻿b");
  });

  it("keeps empty fields, including a trailing one", () => {
    expect(parseCsv(",a,,\n")).toEqual([["", "a", "", ""]]);
    expect(parseCsv("a,")).toEqual([["a", ""]]);
    expect(parseCsv('"",""')).toEqual([["", ""]]);
  });

  it("skips blank lines and lets rows differ in length", () => {
    expect(parseCsv("a,b\n\n\r\n1\n2,3,4\n\n")).toEqual([["a", "b"], ["1"], ["2", "3", "4"]]);
  });

  it("is lenient where bank files bend the rules", () => {
    // Text after a closing quote is kept; a quote mid-field is a character.
    expect(parseCsv('"abc"def,x')).toEqual([["abcdef", "x"]]);
    expect(parseCsv('JOE"S,1')).toEqual([['JOE"S', "1"]]);
    // A quote left open runs to the end of the file.
    expect(parseCsv('a,"open\nstill open')).toEqual([["a", "open\nstill open"]]);
  });

  it("handles an empty input and a file with no final line break", () => {
    expect(parseCsv("")).toEqual([]);
    expect(parseCsv("﻿")).toEqual([]);
    expect(parseCsv("x")).toEqual([["x"]]);
  });

  it("takes another delimiter, and refuses an impossible one", () => {
    expect(parseCsv("a;b\n1;2", { delimiter: ";" })).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
    expect(() => parseCsv("a", { delimiter: '"' })).toThrow();
    expect(() => parseCsv("a", { delimiter: ";;" })).toThrow();
  });

  it("stops early for a preview", () => {
    expect(parseCsv("1\n2\n3\n4", { maxRows: 2 })).toEqual([["1"], ["2"]]);
  });

  it("round-trips with toCsv", () => {
    const rows = [
      ["Date", "Description", "Amount"],
      ["2026-11-01", 'He said "hi", twice', "-1.00"],
      ["2026-11-02", "two\nlines", "2"],
      ["", "", ""],
    ];
    const text = toCsv(rows);
    expect(text.endsWith("\r\n")).toBe(true);
    expect(parseCsv(text)).toEqual(rows);
  });

  it("reads 10,000 rows quickly", () => {
    const rows = Array.from({ length: 10_000 }, (_, i) => [
      "11/01/2026",
      `"SQ *STORE NUMBER ${i}, OAKLAND CA"`,
      `-${(i % 500) + 1}.99`,
    ]);
    const text = ["Date,Description,Amount", ...rows.map((r) => r.join(","))].join("\r\n");
    // CPU time, so other test files running alongside don't count.
    const before = process.cpuUsage();
    const parsed = parseCsv(text);
    const used = process.cpuUsage(before);
    const ms = (used.user + used.system) / 1000;
    expect(parsed).toHaveLength(10_001);
    expect(parsed[10_000][1]).toBe("SQ *STORE NUMBER 9999, OAKLAND CA");
    expect(ms).toBeLessThan(500);
  });
});
