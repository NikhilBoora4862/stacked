/*
 * Signing in with Google: the parts that don't need Google's code. The
 * client ID names this site to Google and is public. The client secret
 * isn't: it lives only in Supabase's settings and is never accepted here.
 */

/** This site's client ID, or undefined: Google's full page is used instead. */
export function googleClientId(raw: string | undefined): string | undefined {
  const id = raw?.trim() ?? "";
  return /^[\w-]+\.apps\.googleusercontent\.com$/.test(id) ? id : undefined;
}

export interface Nonce {
  /** Stays on this page until Google answers, then goes to the auth server with the answer. */
  raw: string;
  /** SHA-256 of it, in hex: what Google signs into the answer. */
  hashed: string;
}

/**
 * Random, and for one sign-in only. The auth server accepts Google's answer
 * only together with the original of the hash inside it, so an answer copied
 * from somewhere else can't be used to sign in.
 */
export async function newNonce(): Promise<Nonce> {
  const hex = (bytes: Uint8Array) =>
    Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const raw = hex(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return { raw, hashed: hex(new Uint8Array(digest)) };
}
