import type { BackupData } from "./backup";
import type { StackedDB } from "./db";
import type { Download } from "./sync-local";
import { withoutStrays } from "./sync-local";
import { jsonOf, keyOf, readRecords, type RecordType, type SyncRecord } from "./sync-records";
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
}

export async function compareSides(db: StackedDB, { changes }: Download): Promise<Sides> {
  const device = await readRecords(db);
  const account = changes.filter((change) => change.row !== null);
  const there = new Map(account.map((r) => [keyOf(r), jsonOf(r)]));
  const shared = device.filter((r) => there.has(keyOf(r)));
  const different = shared.filter((r) => there.get(keyOf(r)) !== jsonOf(r)).length;
  const same =
    device.length === account.length && shared.length === device.length && different === 0;
  return {
    device: asBackup(device),
    account: asBackup(account),
    ask: device.length > 0 && account.length > 0 && !same,
    different,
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
