import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

/* What next.config.ts tells browsers a page may load and talk to. */

afterEach(() => vi.unstubAllEnvs());

const PROJECT = "https://project.supabase.co";

async function headers(env: Record<string, string | undefined> = {}) {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", undefined);
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  vi.resetModules();
  const config = (await import("@/next.config")).default;
  return config.headers!();
}

async function policy(env?: Record<string, string | undefined>) {
  const [{ headers: sent }] = await headers(env);
  const text = sent.find((h) => h.key === "Content-Security-Policy")!.value;
  return Object.fromEntries(text.split("; ").map((rule) => [rule.split(" ")[0], rule.split(" ").slice(1)]));
}

describe("the headers every page is sent with", () => {
  it("cover the whole site, and only a real build: next dev has needs of its own", async () => {
    const all = await headers();
    expect(all.map((h) => h.source)).toEqual(["/:path*"]);
    expect(Object.fromEntries(all[0].headers.map((h) => [h.key, h.value]))).toMatchObject({
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    });
    expect(await headers({ NODE_ENV: "development" })).toEqual([]);
  });

  it("without accounts, a page talks to nobody but this site", async () => {
    const rules = await policy();
    expect(rules["connect-src"]).toEqual(["'self'"]);
    expect(rules["frame-src"]).toEqual(["'none'"]);
    expect(JSON.stringify(rules)).not.toMatch(/https?:|\*/);
  });

  it("with them, only the accounts server and Google's button are added", async () => {
    const rules = await policy({
      NEXT_PUBLIC_SUPABASE_URL: `${PROJECT}/`,
      NEXT_PUBLIC_GOOGLE_CLIENT_ID: "1234567890-example.apps.googleusercontent.com",
    });
    expect(rules["connect-src"]).toEqual(["'self'", PROJECT, "https://accounts.google.com/gsi/"]);
    expect(rules["script-src"]).toEqual(["'self'", "'unsafe-inline'", "https://accounts.google.com/gsi/client"]);
    const outside = JSON.stringify(rules).match(/https?:\/\/[^/"]+/g)!;
    expect(new Set(outside)).toEqual(new Set([PROJECT, "https://accounts.google.com"]));
    expect(JSON.stringify(rules)).not.toMatch(/\*|unsafe-eval/);
  });

  it("no other site can show a page in a frame, and nothing can move where forms or links go", async () => {
    const rules = await policy();
    for (const rule of ["frame-ancestors", "object-src", "base-uri"]) expect(rules[rule], rule).toEqual(["'none'"]);
    expect(rules["form-action"]).toEqual(["'self'"]);
    expect(rules["default-src"]).toEqual(["'self'"]);
  });

  it("a mistyped address leaves accounts out instead of breaking the build", async () => {
    for (const bad of ["", "not a url", "project.supabase.co"]) {
      expect((await policy({ NEXT_PUBLIC_SUPABASE_URL: bad }))["connect-src"]).toEqual(["'self'"]);
    }
  });

  it("nothing in the source loads from an address the policy would block", () => {
    const files = ["app", "components", "lib"].flatMap((root) =>
      readdirSync(root, { recursive: true, encoding: "utf8" })
        .filter((name) => /\.tsx?$/.test(name) && !name.includes("__tests__"))
        .map((name) => join(root, name)),
    );
    expect(files.length).toBeGreaterThan(200);
    const loads = files.flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(/(?:src=|\.src = |fetch\(|import\(|SCRIPT = )["'`{]*(https?:\/\/[^"'`]+)/g)].map((m) => m[1]),
    );
    expect(loads).toEqual(["https://accounts.google.com/gsi/client"]);
  });
});
