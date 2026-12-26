import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

/** What a file imports as soon as it loads: not types, and not import(). */
function loads(file: string): string[] {
  const source = readFileSync(join(ROOT, file), "utf8");
  const found: string[] = [];
  for (const [, clause = "", from] of source.matchAll(
    /^(?:import|export)\s+(?:([^"';]*?)\s+from\s+)?"([^"]+)"/gm,
  )) {
    const named = clause.match(/^\{([^}]*)\}$/)?.[1].split(",").filter((name) => name.trim());
    if (clause.startsWith("type ") || named?.every((name) => /^\s*type\s/.test(name))) continue;
    const base = from.startsWith("@/")
      ? from.slice(2)
      : from.startsWith(".")
        ? relative(ROOT, join(ROOT, dirname(file), from))
        : null;
    if (base === null) continue;
    const path = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find(
      (p) => /\.tsx?$/.test(p) && existsSync(join(ROOT, p)),
    );
    if (path) found.push(path);
  }
  return found;
}

function reach(start: string): Set<string> {
  const seen = new Set([start]);
  for (const file of seen) for (const next of loads(file)) seen.add(next);
  return seen;
}

const PAGES = globSync("app/**/{page,layout,not-found}.tsx", { cwd: ROOT });
const SOURCES = globSync("{app,components,lib}/**/*.{ts,tsx}", { cwd: ROOT }).filter(
  (file) => !file.includes("__tests__"),
);
/** The files whose text matches. */
const mention = (text: RegExp) =>
  SOURCES.filter((file) => text.test(readFileSync(join(ROOT, file), "utf8"))).sort();

/** Only for someone with an account, so only ever downloaded for them. */
const ACCOUNT_ONLY = [
  "lib/crypto.ts",
  "lib/passphrase.ts",
  "lib/strength.ts",
  "lib/sync-engine.ts",
  "lib/sync-local.ts",
  "lib/sync-records.ts",
  "lib/sync-remote.ts",
  "lib/sync-runner.ts",
  "lib/sync-join.ts",
  "components/sync/start-sync.ts",
  "components/sync/sync-card.tsx",
];

describe("what a page loads up front", () => {
  it("follows imports (or the checks below would prove nothing)", () => {
    expect(PAGES).toContain("app/layout.tsx");
    expect(PAGES).toContain("app/account/page.tsx");
    expect(reach("app/layout.tsx")).toContain("components/sync/sync-agent.tsx");
    expect(reach("app/settings/page.tsx")).toContain("lib/sync-text.ts");
    expect(reach("components/sync/sync-card.tsx")).toContain("lib/crypto.ts");
  });

  it.each(PAGES)("%s has none of the encryption or sync code", (page) => {
    const loaded = reach(page);
    expect(ACCOUNT_ONLY.filter((file) => loaded.has(file))).toEqual([]);
  });

  it("only the sign-in card can load Google's code, and only /account has one", () => {
    expect(mention(/accounts\.google\.com|gstatic|googleapis/)).toEqual([
      "components/account/google-identity.ts",
    ]);
    const withIt = PAGES.filter((page) =>
      reach(page).has("components/account/google-identity.ts"),
    );
    expect(withIt).toEqual(["app/account/page.tsx"]);
    // Loading the module loads nothing from Google: drawing the button does.
    expect(mention(/\bgoogleReady\(/)).toEqual([
      "components/account/google-button.tsx",
      "components/account/google-identity.ts",
    ]);
  });

  it("only the form for a new passphrase loads the strength check, when it opens", () => {
    expect(mention(/["']@zxcvbn-ts\//)).toEqual(["lib/strength.ts"]);
    // Named in one place, inside an import(): even the sync screens come without it.
    expect(mention(/["'][^"']*\/strength["']/)).toEqual(["components/sync/use-strength.ts"]);
    expect(mention(/\bimport\("@\/lib\/strength"\)/)).toEqual(["components/sync/use-strength.ts"]);
    expect(reach("components/sync/sync-card.tsx")).not.toContain("lib/strength.ts");
    // It starts when the form does. Unlocking has a form of its own.
    expect(mention(/\buseStrength\(/)).toEqual([
      "components/sync/passphrase-form.tsx",
      "components/sync/use-strength.ts",
    ]);
    expect(mention(/<PassphraseForm\b/)).toEqual([
      "components/sync/join-sync.tsx",
      "components/sync/manage-keys.tsx",
    ]);
  });

  it("adds next to nothing to every page for the check that starts sync", () => {
    expect(loads("components/sync/sync-agent.tsx").sort()).toEqual([
      "components/lazy.ts",
      "components/sync/sync-store.ts",
      "lib/db.ts",
      "lib/session-key.ts",
    ]);
    expect(loads("components/sync/sync-store.ts")).toEqual(["lib/db.ts"]);
  });

  it("keeps sample data out: sync is only ever given the real database", () => {
    const sources = globSync("components/sync/*.{ts,tsx}", { cwd: ROOT }).map((file) =>
      readFileSync(join(ROOT, file), "utf8"),
    );
    expect(sources.some((source) => source.includes("realDatabase()"))).toBe(true);
    for (const source of sources) expect(source).not.toMatch(/\bgetDb\(|demoDatabase\(/);
  });
});
