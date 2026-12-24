"use client";

import { kept, run, type Result } from "./account-actions";

/**
 * Finishes what Google's own button started: its answer goes to the auth
 * server with the nonce it was asked with, and comes back as a session.
 */
export async function signInWithGoogleToken(token: string, nonce: string): Promise<Result> {
  return kept(await run((auth) => auth.signInWithIdToken({ provider: "google", token, nonce })));
}
