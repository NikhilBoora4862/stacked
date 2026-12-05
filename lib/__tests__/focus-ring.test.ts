import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Every .tsx file under app/ and components/. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : path.endsWith(".tsx") ? [path] : [];
  });
}

describe("focus rings", () => {
  it("never pairs outline-none with a focus outline that inherits its 'none'", () => {
    // Tailwind v4: outline-none sets --tw-outline-style: none, and outline-2
    // reads that variable, so the ring never shows without outline-solid.
    const broken: string[] = [];
    for (const file of ["app", "components"].flatMap((d) => sources(join(process.cwd(), d)))) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (
            /(^|[\s"'`])outline-none\b/.test(line) &&
            /focus(-visible)?:outline-\d/.test(line) &&
            !/focus(-visible)?:outline-(solid|dashed|dotted|double)\b/.test(line)
          ) {
            broken.push(`${file.replace(process.cwd() + "/", "")}:${i + 1}`);
          }
        });
    }
    expect(broken).toEqual([]);
  });
});
