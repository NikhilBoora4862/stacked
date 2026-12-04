import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * One radius scale (DESIGN.md, Shape): rounded-sm 4px, md 8px, lg 12px,
 * xl 16px, 2xl 24px, rounded-full for circles. A nested corner may be its
 * parent's radius minus the padding between them, written as a calc() on
 * the scale's variable. No other radius anywhere in the app.
 */
const root = process.cwd();

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : files(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

const sources = [...files(join(root, "app")), ...files(join(root, "components"))]
  // The link-preview card and the app icons are images drawn in pixels.
  .filter((f) => !/app\/(opengraph-image|apple-icon)\.tsx$/.test(f))
  .map((f) => ({ file: relative(root, f), text: readFileSync(f, "utf8") }));

const STEPS = new Set(["sm", "md", "lg", "xl", "2xl", "full", "none"]);

describe("the radius scale", () => {
  it("defines five steps and nothing else", () => {
    const css = readFileSync(join(root, "app/globals.css"), "utf8");
    const theme = css.slice(css.indexOf("@theme {"), css.indexOf("}", css.indexOf("@theme {")));
    const steps = [...theme.matchAll(/--radius-(\w+):\s*(\d+)px/g)].map((m) => [m[1], Number(m[2])]);
    expect(steps).toEqual([
      ["sm", 4],
      ["md", 8],
      ["lg", 12],
      ["xl", 16],
      ["2xl", 24],
    ]);
  });

  it("is the only radius components use", () => {
    const offenders: string[] = [];
    for (const { file, text } of sources) {
      for (const m of text.matchAll(/\brounded(?:-(?:tl|tr|bl|br|t|b|l|r|s|e)(?=-))?-([\w[\]().%+*/-]+)/g)) {
        const value = m[1];
        if (value.startsWith("[")) {
          if (!/^\[calc\(var\(--radius-(sm|md|lg|xl|2xl)\)-\d+(\.\d+)?px\)\]$/.test(value)) {
            offenders.push(`${file}: ${m[0]}`);
          }
        } else if (!STEPS.has(value)) {
          offenders.push(`${file}: ${m[0]}`);
        }
      }
      if (/borderRadius|border-radius/.test(text)) offenders.push(`${file}: inline border radius`);
    }
    expect(offenders).toEqual([]);
  });
});
