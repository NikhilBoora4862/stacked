"use client";

import { accountRemote, syncRunner } from "@/components/sync/start-sync";
import { problemKind } from "@/components/sync/sync-actions";
import { tabStorage } from "@/lib/check-draft";
import { browserStorage, realDatabase } from "@/lib/db";
import { eraseDevice, type KeyStorage } from "@/lib/erase";
import { stopSync } from "@/lib/sync-local";
import { deletionRefusal } from "@/lib/sync-text";
import { signOut } from "./account-actions";
import { forgetSession } from "./use-account";

/** What's left to say once the account is gone. */
export type Deleted = { device: "kept" | "erased" | "not-erased" };

/**
 * Deletes the account on the server, then signs out here. Says so if it
 * couldn't. From the moment the server has done it, nothing that goes wrong
 * on this device can make it look as if the account were still there.
 */
export async function deleteAccount(userId: string, erase: boolean): Promise<Deleted | string> {
  try {
    await (await accountRemote(userId)).deleteAccount();
  } catch (error) {
    return deletionRefusal(problemKind(error));
  }
  await signOut();
  forgetSession();

  const db = realDatabase();
  try {
    // First, so that erasing never looks like deletes waiting to be sent.
    await stopSync(db);
    await syncRunner().load();
    if (!erase) return { device: "kept" };
    await eraseDevice(db, [browserStorage(), tabStorage()] as (KeyStorage | null)[]);
    return { device: "erased" };
  } catch {
    return { device: erase ? "not-erased" : "kept" };
  }
}
