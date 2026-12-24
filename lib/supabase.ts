import type { SupabaseClient } from "@supabase/supabase-js";
import { accountsAvailable } from "./auth";
import { SESSION_KEY } from "./session-key";

/*
 * The one Supabase client. Browser only, and downloaded only when someone
 * uses an account: the library is imported here and nowhere else, always
 * dynamically, so it's in no page's first load and a visitor without an
 * account never fetches it.
 *
 * Both values are public by design. What a signed-in user can reach is
 * decided by Row Level Security in the database, not by this key.
 */

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** False on a copy of Stacked with no Supabase project: accounts are hidden. */
export const ACCOUNTS_ON = accountsAvailable(URL, KEY);

let client: Promise<SupabaseClient> | undefined;

export function supabase(): Promise<SupabaseClient> {
  if (!ACCOUNTS_ON) return Promise.reject(new Error("Accounts aren't set up."));
  client ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(URL!, KEY!, {
      auth: {
        // The link only works in the browser that asked for it, and no
        // token is ever in a URL.
        flowType: "pkce",
        // /account reads the URL itself, so it can explain a bad link.
        detectSessionInUrl: false,
        storageKey: SESSION_KEY,
      },
    }),
  );
  // Offline before it was ever downloaded: try again next time.
  client.catch(() => (client = undefined));
  return client;
}
