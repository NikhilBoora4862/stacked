/*
 * Accounts: the parts that don't need a browser or a network. What makes an
 * email or a new password acceptable, what a sign-in link brought back, who
 * is signed in on this device, and what each failure says.
 *
 * An account is optional everywhere. Nothing here is imported by a page that
 * works without one, except to say whether someone is signed in.
 */

/** Matches the minimum set in Supabase (Sign In / Providers, Email). */
export const PASSWORD_MIN = 10;
/** Supabase hashes with bcrypt, which reads no further than 72 bytes. */
export const PASSWORD_MAX_BYTES = 72;

/** Where the session lives in localStorage. Written by the auth library. */
export const SESSION_KEY = "stacked:account";

export const ACCOUNT_PATH = "/account";
export const RESET_PATH = "/account/reset";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/**
 * True when this copy of Stacked can offer accounts. Only a publishable key
 * is accepted: a secret or service_role key can read every row, so if one is
 * ever pasted in by mistake, accounts stay off rather than run with it.
 */
export function accountsAvailable(url: string | undefined, key: string | undefined): boolean {
  return /^https?:\/\/\S+$/.test(url ?? "") && (key ?? "").startsWith("sb_publishable_");
}

// ---------------------------------------------------------------------------
// Form values
// ---------------------------------------------------------------------------

export function cleanEmail(value: string): string {
  return value.trim();
}

/** What's wrong with an email, or undefined. The link sent to it is the real check. */
export function emailError(value: string): string | undefined {
  const email = cleanEmail(value);
  if (!email) return "Enter your email.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "Enter an email like name@example.com.";
  }
  return undefined;
}

/** What's wrong with a password being chosen, or undefined. */
export function newPasswordError(value: string): string | undefined {
  if (!value) return "Choose a password.";
  if ([...value].length < PASSWORD_MIN) {
    return `Use at least ${PASSWORD_MIN} characters.`;
  }
  if (new TextEncoder().encode(value).length > PASSWORD_MAX_BYTES) {
    return `That's too long. Use ${PASSWORD_MAX_BYTES} characters or fewer.`;
  }
  return undefined;
}

/** What's wrong with a password being typed to sign in, or undefined. */
export function passwordError(value: string): string | undefined {
  return value ? undefined : "Enter your password.";
}

// ---------------------------------------------------------------------------
// Who is signed in
// ---------------------------------------------------------------------------

export interface Account {
  id: string;
  email: string;
}

/**
 * The account in a stored session, or null. Reads only what the library
 * saved, so a page can say who is signed in without loading it, and offline.
 */
export function readAccount(raw: string | null): Account | null {
  if (!raw) return null;
  try {
    const session: unknown = JSON.parse(raw);
    if (typeof session !== "object" || session === null) return null;
    const { user, refresh_token } = session as { user?: unknown; refresh_token?: unknown };
    if (typeof refresh_token !== "string" || !refresh_token) return null;
    if (typeof user !== "object" || user === null) return null;
    const { id, email } = user as { id?: unknown; email?: unknown };
    if (typeof id !== "string" || !id) return null;
    return { id, email: typeof email === "string" ? email : "" };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Coming back from an email link or Google
// ---------------------------------------------------------------------------

export type Callback =
  | { kind: "none" }
  /** A one-time code to exchange for a session. */
  | { kind: "code"; code: string }
  /** The link was refused before it got here. */
  | { kind: "error"; message: string };

/**
 * What a sign-in link brought back in the URL. An error can arrive in the
 * query or after the #. Its own wording is never shown: anyone can write a
 * link, so only the code is used, to pick one of our messages.
 */
export function readCallback(href: string): Callback {
  const url = new URL(href);
  const query = url.searchParams;
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  const param = (name: string) => query.get(name) ?? hash.get(name);

  if (param("error") || param("error_code")) {
    return { kind: "error", message: callbackErrorMessage(param("error_code"), param("error")) };
  }
  const code = query.get("code");
  return code ? { kind: "code", code } : { kind: "none" };
}

function callbackErrorMessage(code: string | null, error: string | null): string {
  const known = messageFor(code);
  if (known) return known;
  // Pressing Cancel on Google's page comes back as access_denied.
  if (error === "access_denied") return "Sign-in was cancelled. Nothing was changed.";
  return LINK_FAILED;
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

export const OFFLINE =
  "Couldn't reach the server. Check your connection and try again. Everything else in Stacked works offline.";
export const LINK_FAILED =
  "That link didn't work. It may have been used already. Ask for a new one below.";
export const LINK_EXPIRED =
  "That link has expired or was already used. Ask for a new one below.";
/** The link was opened somewhere other than where it was asked for. */
export const WRONG_BROWSER =
  "Open the link in the same browser you asked for it from, or ask for a new one below.";
/** Added on /account: the server confirms the email before the browser matters. */
export const CONFIRMED_ANYWAY =
  "If you were confirming your email, that's done: sign in with your password.";
export const STORAGE_BLOCKED =
  "Your browser is blocking storage (private browsing?), so it can't keep you signed in.";
const UNKNOWN = "Something went wrong. Nothing was changed. Try again.";

const MESSAGES: Record<string, string> = {
  invalid_credentials: "That email and password don't match an account.",
  email_not_confirmed: "Confirm your email first: open the link we sent you.",
  email_address_invalid: "That email address can't be used. Check it for typos.",
  email_address_not_authorized: "We can't send email to that address yet.",
  weak_password: `That password is too easy to guess. Use at least ${PASSWORD_MIN} characters.`,
  same_password: "That's already your password. Choose a different one.",
  over_email_send_rate_limit: "Too many emails were sent just now. Wait a while, then try again.",
  over_request_rate_limit: "Too many tries just now. Wait a few minutes, then try again.",
  signup_disabled: "New accounts are turned off right now.",
  user_banned: "This account can't sign in.",
  provider_disabled: "Signing in with Google isn't available right now.",
  oauth_provider_not_supported: "Signing in with Google isn't available right now.",
  reauthentication_needed:
    "It's been a while since you signed in. Sign out, use “Forgot your password?”, and follow the link we send.",
  session_not_found: "You've been signed out. Sign in again.",
  otp_expired: LINK_EXPIRED,
  flow_state_expired: LINK_EXPIRED,
  flow_state_not_found: LINK_EXPIRED,
  bad_oauth_state: LINK_FAILED,
  bad_code_verifier: WRONG_BROWSER,
  pkce_code_verifier_not_found: WRONG_BROWSER,
};

/** Own keys only: a code can come from a link, and "constructor" isn't one. */
function messageFor(code: unknown): string | undefined {
  return typeof code === "string" && Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : undefined;
}

/** Plain words for anything the auth library returns or throws. */
export function authMessage(error: unknown): string {
  const { code, name, status } = (error ?? {}) as {
    code?: unknown;
    name?: unknown;
    status?: unknown;
  };
  const known = messageFor(code);
  if (known) return known;
  if (name === "AuthSessionMissingError") return MESSAGES.session_not_found;
  if (status === 429) return MESSAGES.over_request_rate_limit;
  // No connection: the library's own error, a failed fetch, or its code
  // not loading (it's only downloaded when it's needed).
  if (
    name === "AuthRetryableFetchError" ||
    name === "ChunkLoadError" ||
    error instanceof TypeError
  ) {
    return OFFLINE;
  }
  return UNKNOWN;
}

/** True when the fix is to send the confirmation email again. */
export function needsConfirmation(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === "email_not_confirmed";
}
