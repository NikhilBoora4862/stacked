"use client";

import { useState } from "react";
import { type BackupData, backupFileName, buildBackupFile, serializeBackup } from "@/lib/backup";
import { type createKeys, type Secret, type SyncKeys, unlock } from "@/lib/crypto";
import { realDatabase } from "@/lib/db";
import { downloadFile } from "@/lib/download";
import { todayISO } from "@/lib/format";
import { saveLastBackup } from "@/lib/last-backup";
import { readAllData } from "@/lib/repo";
import { download, type ProblemKind, SyncProblem } from "@/lib/sync-engine";
import { compareSides, type Sides } from "@/lib/sync-join";
import {
  ChangedError,
  type Choice,
  type Download,
  type HeldKey,
  readState,
  startSync,
  stopSync,
} from "@/lib/sync-local";
import { refusalText } from "@/lib/sync-text";
import { accountRemote, syncRunner } from "./start-sync";

/*
 * What the sync screens do. Everything here throws a SyncProblem if it
 * can't; useTask turns that into words.
 */

export type NewKeys = Awaited<ReturnType<typeof createKeys>>;

export const problemKind = (error: unknown): ProblemKind =>
  error instanceof SyncProblem ? error.kind : "failed";

/** Runs what a button asked for. `failed` says what went wrong, or what the task returned. */
export function useTask() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  async function run(task: () => Promise<string | void>) {
    setBusy(true);
    setFailed(null);
    try {
      const refusal = await task();
      if (refusal) setFailed(refusal);
    } catch (error) {
      setFailed(refusalText(problemKind(error)));
    }
    setBusy(false);
  }
  return { busy, failed, run, clear: () => setFailed(null) };
}

/** The account's wrapped keys, or null if it doesn't sync yet. */
export async function findKeys(userId: string): Promise<SyncKeys | null> {
  return (await accountRemote(userId)).keys();
}

/** Turns sync on, from this device. False if another device just did. */
export async function setUpSync(userId: string, made: NewKeys, remember: boolean): Promise<boolean> {
  const { keys, dataKey } = made;
  if (!(await (await accountRemote(userId)).addKeys(keys))) return false;
  await addAll({ userId, keyId: keys.keyId, dataKey }, { changes: [], cursor: 0, unreadable: 0 }, remember);
  return true;
}

/** The data key, or null if the passphrase or recovery key is wrong. */
export async function openKeys(userId: string, keys: SyncKeys, secret: Secret): Promise<HeldKey | null> {
  const dataKey = await unlock(userId, keys, secret);
  return dataKey && { userId, keyId: keys.keyId, dataKey };
}

export interface Meeting {
  got: Download;
  sides: Sides;
}

/**
 * With the key: carries on if this device had joined before. If it hadn't,
 * reads what's in the account, and joins unless there's something to ask.
 */
export async function joinWith(key: HeldKey, remember: boolean): Promise<Meeting | null> {
  const db = realDatabase();
  const state = await readState(db);
  if (state?.userId === key.userId && state.keyId === key.keyId) {
    await syncRunner().unlocked(key, remember);
    return null;
  }
  const got = await download(await accountRemote(key.userId), key.dataKey, key);
  const foreign = state !== undefined && state.userId !== key.userId;
  const sides = await compareSides(db, got, foreign);
  if (sides.ask) return { got, sides };
  await addAll(key, got, remember);
  return null;
}

/** Joins with everything from both sides: there was nothing to choose between. */
async function addAll(key: HeldKey, got: Download, remember: boolean): Promise<void> {
  await startSync(realDatabase(), key, got, "merge", Date.now());
  await syncRunner().unlocked(key, remember);
}

/**
 * Joins the way the person chose. If what's on this device has changed since
 * they were asked, nothing is touched: it returns the question again.
 */
export async function joinAccount(
  key: HeldKey,
  { got, sides }: Meeting,
  choice: Choice,
  remember: boolean,
): Promise<Meeting | null> {
  const db = realDatabase();
  try {
    await startSync(db, key, got, choice, Date.now(), sides.shown);
  } catch (error) {
    if (!(error instanceof ChangedError)) throw error;
    return { got, sides: await compareSides(db, got) };
  }
  await syncRunner().unlocked(key, remember);
  return null;
}

/** Deletes the encrypted copy nobody can open. Everything on this device stays. */
export async function startOver(userId: string, keyId: string): Promise<void> {
  await (await accountRemote(userId)).removeKeys(keyId);
  await stopSync(realDatabase());
  await syncRunner().load();
}

/** Everything on this device, imported statements included. */
export async function downloadThisDevice(): Promise<void> {
  const today = todayISO();
  saveBackup(await readAllData(realDatabase()), backupFileName(today));
  saveLastBackup(today);
}

/** What's in the account. */
export async function downloadAccount({ account }: Sides): Promise<void> {
  saveBackup(account, `stacked-account-backup-${todayISO()}.json`);
}

function saveBackup(data: BackupData, name: string) {
  const file = buildBackupFile(data, new Date().toISOString());
  downloadFile(name, serializeBackup(file), "application/json");
}
