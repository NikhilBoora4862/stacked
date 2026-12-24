"use client";

import {
  ACCOUNT_PATH,
  authMessage,
  cleanEmail,
  needsConfirmation,
  OFFLINE,
  RESET_PATH,
  STORAGE_BLOCKED,
} from "@/lib/auth";
import { accountClient, currentAccount } from "./use-account";

/*
 * Everything that talks to the auth server. Each returns what happened, in
 * words, and never throws: a component shows `message` and moves on.
 */

export type Result = { ok: true } | { ok: false; message: string; unconfirmed?: boolean };

type Client = Awaited<ReturnType<typeof accountClient>>;

export async function run(
  action: (auth: Client["auth"]) => Promise<{ error: unknown }>,
): Promise<Result> {
  try {
    const { error } = await action((await accountClient()).auth);
    if (!error) return { ok: true };
    return { ok: false, message: authMessage(error), unconfirmed: needsConfirmation(error) };
  } catch (error) {
    return { ok: false, message: authMessage(error) };
  }
}

/** Signed in, as far as the server is concerned: is it on this device too? */
export function kept(result: Result): Result {
  return result.ok && !currentAccount() ? { ok: false, message: STORAGE_BLOCKED } : result;
}

/** Where an email link or Google brings people back: this same site. */
const back = (path: string) => window.location.origin + path;

export async function signIn(email: string, password: string): Promise<Result> {
  return kept(
    await run((auth) => auth.signInWithPassword({ email: cleanEmail(email), password })),
  );
}

/**
 * Sends the confirmation email. It succeeds the same way for an address that
 * already has an account, so this can't be used to find out who has one.
 */
export function signUp(email: string, password: string): Promise<Result> {
  return run((auth) =>
    auth.signUp({
      email: cleanEmail(email),
      password,
      options: { emailRedirectTo: back(ACCOUNT_PATH) },
    }),
  );
}

export function resendConfirmation(email: string): Promise<Result> {
  return run((auth) =>
    auth.resend({
      type: "signup",
      email: cleanEmail(email),
      options: { emailRedirectTo: back(ACCOUNT_PATH) },
    }),
  );
}

/** Emails a link that signs in, and creates the account if it's new. */
export function sendLink(email: string): Promise<Result> {
  return run((auth) =>
    auth.signInWithOtp({
      email: cleanEmail(email),
      options: { emailRedirectTo: back(ACCOUNT_PATH) },
    }),
  );
}

export function sendReset(email: string): Promise<Result> {
  return run((auth) =>
    auth.resetPasswordForEmail(cleanEmail(email), { redirectTo: back(RESET_PATH) }),
  );
}

export function setPassword(password: string): Promise<Result> {
  return run((auth) => auth.updateUser({ password }));
}

/** Leaves for Google's full page; it comes back to /account. The other way is google-token.ts. */
export async function signInWithGoogle(): Promise<Result> {
  // Offline, it would leave for the browser's own error page.
  if (!navigator.onLine) return { ok: false, message: OFFLINE };
  return run((auth) =>
    auth.signInWithOAuth({ provider: "google", options: { redirectTo: back(ACCOUNT_PATH) } }),
  );
}

/** This device only: other devices stay signed in. Works offline. */
export async function signOut(): Promise<Result> {
  const result = await run((auth) => auth.signOut({ scope: "local" }));
  // Offline, the session is already gone from here; only telling the server failed.
  return currentAccount() ? result : { ok: true };
}

const exchanges = new Map<string, Promise<Result>>();

/** Swaps a link's code for a session. A code works once, so each is tried once. */
export function finishSignIn(code: string): Promise<Result> {
  let exchange = exchanges.get(code);
  if (!exchange) {
    exchange = run((auth) => auth.exchangeCodeForSession(code)).then(kept);
    exchanges.set(code, exchange);
  }
  return exchange;
}
