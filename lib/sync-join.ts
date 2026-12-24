import { type BackupData, withoutStrays } from "./backup";
import type { StackedDB } from "./db";
import { type Contents, contentsOf, type Download } from "./sync-local";
import { readRecords, type RecordType, type SyncRecord } from "./sync-records";
import type { PaySchedule } from "./types";

/*
 * Before a device joins an account that already has data: what's on each
 * side, and whether there's anything to ask.
 */

export interface Sides {
  device: BackupData;
  account: BackupData;
  /** Both have something, and it isn't the same: the person has to choose. */
  ask: boolean;
  /** How many records are in both, but not the same. */
  different: number;
  /** What this comparison saw here, so the answer can't be used on anything else. */
  shown: Contents;
}

/** `foreign`: what's here last synced with someone else's account, so always ask. */
export async function compareSides(
  db: StackedDB,
  { changes }: Download,
  foreign = false,
): Promise<Sides> {
  const device = await readRecords(db);
  const account = changes.filter((change) => change.row !== null);
  const here = contentsOf(device);
  const there = contentsOf(account);
  const shared = [...here].filter(([key]) => there.has(key));
  const different = shared.filter(([key, json]) => there.get(key) !== json).length;
  const same = here.size === there.size && shared.length === here.size && different === 0;
  return {
    device: asBackup(device),
    account: asBackup(account),
    ask: here.size > 0 && (there.size > 0 || foreign) && !same,
    different,
    shown: here,
  };
}

/**
 * Records as a backup file holds them. It says nothing about imported
 * transactions, which aren't in an account, so importing it leaves those
 * on the device alone.
 */
export function asBackup(records: SyncRecord[]): BackupData {
  const rows = <T>(type: RecordType) =>
    records.flatMap((r) => (r.type === type && r.row ? [r.row as T] : []));
  const plans = rows<BackupData["plans"][number]>("plan");
  const schedule = rows<PaySchedule>("pay_schedule")[0];
  return {
    ...withoutStrays(plans, rows("payment"), rows("extra_payment")),
    plans,
    paySchedule: schedule
      ? {
          frequency: schedule.frequency,
          nextPayDate: schedule.nextPayDate,
          netPayCents: schedule.netPayCents,
        }
      : null,
    subscriptions: rows("subscription"),
    debts: rows("debt"),
    bills: rows("bill"),
  };
}
