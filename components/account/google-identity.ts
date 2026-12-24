"use client";

import { googleClientId, newNonce } from "@/lib/google";

/*
 * Google's sign-in library. It draws the button and opens Google's own small
 * window, which names this site rather than the auth server's address.
 *
 * It's the only code Stacked runs that Stacked doesn't serve, so it's loaded
 * by the sign-in card and nowhere else, and it never shares a page with a
 * sync passphrase: once someone is signed in, /account starts again without
 * it (googleCodeHere).
 */

const SCRIPT = "https://accounts.google.com/gsi/client";
/** How long to wait for it before going back to the full page. */
const PATIENCE_MS = 5000;
const CLIENT_ID = googleClientId(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);

/** What's used of it: developers.google.com/identity/gsi/web/reference/js-reference */
interface GoogleId {
  initialize(options: {
    client_id: string;
    nonce: string;
    callback: (answer: { credential?: unknown }) => void;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type: "standard";
      size: "large";
      text: "continue_with";
      shape: "rectangular";
      logo_alignment: "center";
      locale: string;
      theme: "outline" | "outline_dark";
      width: number;
      click_listener: () => void;
    },
  ): void;
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

/** Google's answer, and the nonce it was asked with. */
export type OnToken = (token: string, nonce: string) => void;

/**
 * Whether to ask Google for its button. Not without a client ID, and not in
 * an app on an iPhone's Home Screen, where the window it opens can't answer.
 */
export function googleButtonOn(): boolean {
  const { standalone } = navigator as Navigator & { standalone?: boolean };
  return CLIENT_ID !== undefined && standalone !== true;
}

let library: Promise<GoogleId> | undefined;

/** True once Google's code is on this page, or on its way. Only a new page is rid of it. */
export const googleCodeHere = (): boolean => library !== undefined;

function load(): Promise<GoogleId> {
  library ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => {
      const id = window.google?.accounts?.id;
      if (id) resolve(id);
      else reject(new Error("Google's sign-in code didn't start."));
    };
    // Offline or blocked: nothing of it is here, and next time it may load.
    script.onerror = () => {
      script.remove();
      library = undefined;
      reject(new Error("Google's sign-in code didn't load."));
    };
    document.head.append(script);
  });
  return library;
}

let answer: OnToken | undefined;
/** Google keeps one set-up per page: this one, until its nonce is used. */
let ready: Promise<GoogleId> | undefined;

async function setUp(): Promise<GoogleId> {
  const [google, nonce] = await Promise.all([load(), newNonce()]);
  google.initialize({
    client_id: CLIENT_ID!,
    nonce: nonce.hashed,
    callback: ({ credential }) => {
      ready = undefined;
      if (typeof credential === "string") answer?.(credential, nonce.raw);
    },
  });
  return google;
}

/** Google's library, ready to draw a button. Rejects if it can't be had: use the full page. */
export async function googleReady(onToken: OnToken): Promise<GoogleId> {
  answer = onToken;
  ready ??= setUp();
  ready.catch(() => (ready = undefined));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Google took too long.")), PATIENCE_MS);
  });
  return Promise.race([ready, tooLong]).finally(() => clearTimeout(timer));
}
