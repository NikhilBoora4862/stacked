import { format, isSameDay, isSameYear, subDays } from "date-fns";
import type { ProblemKind } from "./sync-engine";

/*
 * Sync in words: what Settings and the Account page say about it. Small, so
 * those pages can say it without loading sync itself.
 */

export type SyncStatus =
  /** Just opened: not known yet. */
  | { phase: "starting" }
  /**
   * This device doesn't sync. `problem`: it did a moment ago, and why it
   * stopped. `foreign`: what's on it last synced with someone else's account.
   */
  | { phase: "off"; problem: ProblemKind | null; foreign?: true }
  /** It does, once it has the passphrase. */
  | { phase: "locked" }
  | {
      phase: "on";
      syncing: boolean;
      problem: ProblemKind | null;
      /** When a sync last finished, in milliseconds. */
      syncedAt: number | null;
      /** Something in the account couldn't be read here. */
      unreadable: boolean;
    };

/** Transactions from statements never sync. Said wherever sync is offered. */
export const STATEMENTS_STAY =
  "Transactions from statements you import never sync. They stay on the device you imported them on.";

/** Before joining a device whose data last synced with another account. */
export const FOREIGN =
  "What's on this device last synced with a different account.";

/** They were asked what to keep, and then something here changed. */
export const CHANGED_SINCE =
  "Something on this device has changed since you opened this, so nothing was done. Check the numbers above and choose again.";

export const UNREADABLE =
  "Some of what's in your account can't be read on this device, so it was left out. If you use a newer version of Stacked elsewhere, reload this page to update.";

const PROBLEMS: Record<ProblemKind, { title: string; text: string }> = {
  offline: {
    title: "Offline",
    text: "Changes are saved on this device and sync when you're back online.",
  },
  busy: {
    title: "Couldn't sync",
    text: "The server isn't answering right now. Your changes are saved on this device, and Stacked will try again.",
  },
  unavailable: {
    title: "Sync isn't available yet",
    text: "Nothing on this device has changed. Everything in Stacked works without it.",
  },
  "signed-out": {
    title: "Couldn't sync",
    text: "Your sign-in has ended. Sign out here, then sign in again. Nothing on this device is lost.",
  },
  "key-changed": {
    title: "Sync stopped on this device",
    text: "It was started over, or your account was deleted, on another device. Nothing on this one was changed.",
  },
  full: {
    title: "Couldn't sync",
    text: "Your account is full, so new changes are only on this device.",
  },
  failed: {
    title: "Couldn't sync",
    text: "Something went wrong. Nothing on this device was lost.",
  },
};

/** The same, for something a person just asked for and didn't get. */
const REFUSALS: Record<ProblemKind, string> = {
  offline: "Couldn't reach the server. Check your connection and try again.",
  busy: "The server isn't answering right now. Try again in a few minutes.",
  unavailable: "Sync isn't available yet. Nothing was changed.",
  "signed-out": "Your sign-in has ended. Sign out here, then sign in again.",
  "key-changed": "Sync was started over, or your account was deleted, on another device. Reload this page to carry on.",
  full: "Your account is full. Nothing was changed.",
  failed: "Something went wrong. Nothing was changed. Try again.",
};

export const refusalText = (kind: ProblemKind): string => REFUSALS[kind];

/**
 * When changing the passphrase or the recovery key didn't work. The answer
 * can get lost after the server has made the change, and someone who then
 * throws the new one away could be left with neither.
 */
export function keyChangeRefusal(kind: ProblemKind, what: "passphrase" | "recovery"): string {
  if (kind !== "offline" && kind !== "busy") return REFUSALS[kind];
  const name = what === "passphrase" ? "passphrase" : "recovery key";
  return `The server didn't answer, so your ${name} may or may not have changed. Keep both, and try again.`;
}

/** When deleting an account didn't work. An answer can get lost on the way back, so it's never too sure. */
export function deletionRefusal(kind: ProblemKind): string {
  if (kind === "signed-out") {
    return "Your sign-in has ended. Sign out, sign in again, then come back here. If you can't sign in, the account is already deleted.";
  }
  if (kind === "unavailable") {
    return "Deleting an account isn't available yet. Nothing was deleted.";
  }
  if (kind === "offline" || kind === "busy") {
    return "The server didn't answer, so your account may still be there. Check your connection and try again.";
  }
  return "Something went wrong, so your account may still be there. Try again.";
}

export const problemTitle = (kind: ProblemKind): string => PROBLEMS[kind].title;
export const problemText = (kind: ProblemKind): string => PROBLEMS[kind].text;

/** "today at 3:42 PM", "yesterday at 9:05 AM", "Dec 20 at 9:05 AM". */
export function momentText(at: number, now: number): string {
  const time = format(at, "h:mm a");
  if (isSameDay(at, now)) return `today at ${time}`;
  if (isSameDay(at, subDays(now, 1))) return `yesterday at ${time}`;
  return `${format(at, isSameYear(at, now) ? "MMM d" : "MMM d, yyyy")} at ${time}`;
}

/** What a device that syncs says about it: a word or two, then the rest. */
export function syncLines(
  status: Extract<SyncStatus, { phase: "on" }>,
  now: number,
): { title: string; text: string } {
  const { syncing, problem, syncedAt } = status;
  const last = syncedAt === null ? null : `Last synced ${momentText(syncedAt, now)}.`;
  if (syncing) return { title: "Syncing…", text: last ?? "The first time can take a moment." };
  if (problem) {
    return { title: problemTitle(problem), text: [problemText(problem), last].filter(Boolean).join(" ") };
  }
  return last ? { title: "Synced", text: last } : { title: "Waiting to sync", text: "Nothing has synced yet." };
}
