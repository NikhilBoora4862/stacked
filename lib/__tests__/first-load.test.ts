import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("first-load JavaScript", () => {
  it("loads the Store combobox after the page is up, not with the plan form", () => {
    const field = read("components/plans/store-field.tsx");
    const form = read("components/plans/plan-form.tsx");
    // Only the lazy wrapper is imported by the form; Base UI's Autocomplete
    // comes in through a dynamic import.
    expect(form).toContain('from "./store-field"');
    expect(form).not.toContain("@base-ui/react/autocomplete");
    expect(field).not.toMatch(/^import .*@base-ui/m);
    expect(field).not.toMatch(/^import .*store-autocomplete/m);
    expect(field).toContain('import("./store-autocomplete")');
    expect(field).toContain("whenIdle(");
    expect(field).toContain("onFocus={() => start.current()}");
  });

  it("keeps the stand-in the same field: same id, size, value and labels", () => {
    const field = read("components/plans/store-field.tsx");
    const combo = read("components/plans/store-autocomplete.tsx");
    for (const shared of [
      'cn(INPUT_CLASS, "h-11 text-base")',
      'placeholder="e.g. Nike"',
      'autoComplete="off"',
    ]) {
      expect(field, shared).toContain(shared);
      expect(combo, shared).toContain(shared);
    }
    expect(field).toContain("aria-describedby={props.describedBy}");
    expect(field).toContain("setSelectionRange(caret.start, caret.end)");
  });
});
