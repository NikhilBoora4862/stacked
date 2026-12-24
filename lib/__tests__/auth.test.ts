import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  AuthApiError,
  AuthPKCECodeVerifierMissingError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
  AuthWeakPasswordError,
} from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import {
  accountsAvailable,
  authMessage,
  cleanEmail,
  emailError,
  LINK_EXPIRED,
  LINK_FAILED,
  needsConfirmation,
  newPasswordError,
  OFFLINE,
  PASSWORD_MIN,
  passwordError,
  readAccount,
  readCallback,
  WRONG_BROWSER,
} from "@/lib/auth";

const SITE = "https://stackedtracker.vercel.app";

describe("turning accounts on", () => {
  const url = "https://abc.supabase.co";

  it("needs a project URL and a publishable key", () => {
    expect(accountsAvailable(url, "sb_publishable_abc")).toBe(true);
    expect(accountsAvailable(undefined, "sb_publishable_abc")).toBe(false);
    expect(accountsAvailable(url, undefined)).toBe(false);
    expect(accountsAvailable("", "")).toBe(false);
    expect(accountsAvailable("abc.supabase.co", "sb_publishable_abc")).toBe(false);
  });

  it("refuses a secret key, or an old-style key that could be service_role", () => {
    expect(accountsAvailable(url, "sb_secret_abc")).toBe(false);
    expect(accountsAvailable(url, "eyJhbGciOiJIUzI1NiJ9.e30.x")).toBe(false);
  });
});

describe("email and password", () => {
  it("accepts ordinary emails, with stray spaces", () => {
    for (const ok of ["a@b.co", "first.last+tag@mail.example.com", "  a@b.co "]) {
      expect(emailError(ok), ok).toBeUndefined();
    }
    expect(cleanEmail("  a@b.co ")).toBe("a@b.co");
  });

  it("says what's wrong with the rest", () => {
    expect(emailError("   ")).toBe("Enter your email.");
    for (const bad of ["a", "a@b", "a b@c.co", "a@@b.co", "@b.co"]) {
      expect(emailError(bad), bad).toMatch(/name@example\.com/);
    }
  });

  it("a new password is 10 characters or more, and no longer than bcrypt reads", () => {
    expect(PASSWORD_MIN).toBe(10);
    expect(newPasswordError("")).toBe("Choose a password.");
    expect(newPasswordError("123456789")).toBe("Use at least 10 characters.");
    expect(newPasswordError("1234567890")).toBeUndefined();
    expect(newPasswordError("a".repeat(72))).toBeUndefined();
    expect(newPasswordError("a".repeat(73))).toMatch(/too long/);
    // Counted as people count: nine emoji are nine characters, though 36 bytes.
    expect(newPasswordError("🙂".repeat(9))).toMatch(/at least 10/);
    expect(newPasswordError("🙂".repeat(19))).toMatch(/too long/);
  });

  it("signing in only needs something typed: old rules may have been different", () => {
    expect(passwordError("")).toBe("Enter your password.");
    expect(passwordError("short")).toBeUndefined();
  });
});

describe("who is signed in", () => {
  const session = { access_token: "a", refresh_token: "r", user: { id: "u1", email: "a@b.co" } };

  it("reads the account from the stored session", () => {
    expect(readAccount(JSON.stringify(session))).toEqual({ id: "u1", email: "a@b.co" });
  });

  it("is nobody when there's no session, or it can't be read", () => {
    for (const raw of [
      null,
      "",
      "null",
      "[]",
      "42",
      "{not json",
      JSON.stringify({ ...session, user: null }),
      JSON.stringify({ ...session, user: { email: "a@b.co" } }),
      JSON.stringify({ ...session, refresh_token: "" }),
    ]) {
      expect(readAccount(raw), String(raw)).toBeNull();
    }
  });
});

describe("coming back from a link", () => {
  it("does nothing on an ordinary visit", () => {
    expect(readCallback(`${SITE}/account`)).toEqual({ kind: "none" });
    expect(readCallback(`${SITE}/account?x=1#top`)).toEqual({ kind: "none" });
  });

  it("finds the one-time code", () => {
    expect(readCallback(`${SITE}/account?code=abc-123`)).toEqual({ kind: "code", code: "abc-123" });
  });

  it("explains an expired link, wherever the error is in the URL", () => {
    const query = "error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid";
    for (const href of [`${SITE}/account?${query}`, `${SITE}/account#${query}`]) {
      expect(readCallback(href)).toEqual({ kind: "error", message: LINK_EXPIRED });
    }
  });

  it("knows a cancelled Google sign-in from a broken link", () => {
    expect(readCallback(`${SITE}/account?error=access_denied`)).toMatchObject({
      message: expect.stringMatching(/cancelled/),
    });
    expect(readCallback(`${SITE}/account?error=server_error`)).toMatchObject({
      message: LINK_FAILED,
    });
  });

  it("never repeats the URL's own words, and an error beats a code", () => {
    const callback = readCallback(
      `${SITE}/account?code=x&error=server_error&error_code=constructor&error_description=Call+555-0100`,
    );
    expect(callback).toEqual({ kind: "error", message: LINK_FAILED });
  });

  it("ignores tokens put straight in the URL: only a code can sign in", () => {
    expect(readCallback(`${SITE}/account#access_token=evil&refresh_token=evil`)).toEqual({
      kind: "none",
    });
  });
});

describe("messages", () => {
  it("covers what the auth library really returns", () => {
    const api = (code: string, status = 400) => new AuthApiError("raw", status, code);
    expect(authMessage(api("invalid_credentials"))).toMatch(/don't match/);
    expect(authMessage(api("email_not_confirmed"))).toMatch(/Confirm your email/);
    expect(authMessage(api("over_email_send_rate_limit", 429))).toMatch(/Too many emails/);
    expect(authMessage(api("email_address_not_authorized"))).toMatch(/can't send email/);
    expect(authMessage(new AuthWeakPasswordError("raw", 422, ["length"]))).toMatch(/at least 10/);
    expect(authMessage(new AuthPKCECodeVerifierMissingError())).toBe(WRONG_BROWSER);
    expect(authMessage(new AuthRetryableFetchError("raw", 0))).toBe(OFFLINE);
    expect(authMessage(new AuthSessionMissingError())).toMatch(/signed out/);
    expect(authMessage(new AuthApiError("raw", 429, "something_new"))).toMatch(/Too many tries/);
  });

  it("treats a failed download or fetch as being offline", () => {
    expect(authMessage(new TypeError("Failed to fetch"))).toBe(OFFLINE);
    expect(authMessage(Object.assign(new Error("x"), { name: "ChunkLoadError" }))).toBe(OFFLINE);
  });

  it("has something to say about anything else, without the raw text", () => {
    for (const odd of [undefined, null, "boom", {}, new Error("secret detail"), new AuthApiError("secret detail", 500, "toString")]) {
      expect(authMessage(odd)).toMatch(/Something went wrong/);
    }
  });

  it("offers the confirmation email again only when that's the problem", () => {
    expect(needsConfirmation(new AuthApiError("raw", 400, "email_not_confirmed"))).toBe(true);
    expect(needsConfirmation(new AuthApiError("raw", 400, "invalid_credentials"))).toBe(false);
    expect(needsConfirmation(null)).toBe(false);
  });
});

/** Every source file under the app's own folders. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : sources(path);
    return /\.(ts|tsx|js|mjs)$/.test(name) ? [path] : [];
  });
}

describe("an account stays optional, and out of the way", () => {
  const files = ["app", "components", "lib"].flatMap(sources);
  const read = (path: string) => readFileSync(path, "utf8");

  it("the Supabase library is only ever loaded on demand, from one file", () => {
    const users = files.filter((f) => read(f).includes("@supabase/"));
    expect(users).toEqual([join("lib", "supabase.ts")]);
    const source = read(users[0]);
    expect(source).toMatch(/^import type .*"@supabase\/supabase-js";$/m);
    expect(source).not.toMatch(/^import (?!type).*@supabase/m);
    expect(source).toContain('import("@supabase/supabase-js")');
  });

  it("no source file mentions a secret key's variable", () => {
    for (const f of files) expect(read(f), f).not.toMatch(/SERVICE_ROLE|SUPABASE_SECRET/);
  });

  it("offers exactly three ways in", () => {
    const actions = read(join("components", "account", "account-actions.ts"));
    expect(actions.match(/auth\.signIn\w+/g)?.sort()).toEqual([
      "auth.signInWithOAuth",
      "auth.signInWithOtp",
      "auth.signInWithPassword",
    ]);
    expect(actions.match(/provider: "\w+"/g)).toEqual(['provider: "google"']);
  });

  it("Google's own button is the same third way, not a fourth, and always has a nonce", () => {
    const uses = (text: RegExp) => files.flatMap((f) => (read(f).match(text) ?? []).map((m) => [f, m]));
    const inAccount = (name: string) => join("components", "account", name);
    // Everywhere, not just in account-actions.ts: those three, and this.
    expect(uses(/\.signInWith\w+\(/g).map(([f, m]) => `${f} ${m}`).sort()).toEqual([
      `${inAccount("account-actions.ts")} .signInWithOAuth(`,
      `${inAccount("account-actions.ts")} .signInWithOtp(`,
      `${inAccount("account-actions.ts")} .signInWithPassword(`,
      `${inAccount("google-token.ts")} .signInWithIdToken(`,
    ]);
    expect(uses(/\.signInWithIdToken\(.*/g)).toEqual([
      [inAccount("google-token.ts"), '.signInWithIdToken({ provider: "google", token, nonce })));'],
    ]);
    // Google is only ever given the hash.
    const identity = read(inAccount("google-identity.ts"));
    expect(identity).toContain("nonce: nonce.hashed");
    expect(identity.match(/nonce\.raw/g)).toHaveLength(1);
    expect(identity).toContain("answer?.(credential, nonce.raw)");
  });

  it("the Account page says so, with a way to carry on without one", () => {
    const view = read(join("components", "account", "account-view.tsx"));
    expect(view).toContain("Continue without an account");
    expect(view).toContain("Everything in Stacked works without one.");
  });
});
