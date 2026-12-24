/*
 * Error copy shared across pages, so the same problem always reads the same.
 * Every write failure comes from storage being unavailable (often private
 * browsing), and says so.
 */

const STORAGE = "Your browser may be blocking storage (private browsing?).";

export const SAVE_FAILED = `Couldn't save. ${STORAGE}`;
export const DELETE_FAILED = `Couldn't delete this plan. ${STORAGE}`;
export const DELETE_SUBSCRIPTION_FAILED = `Couldn't delete this subscription. ${STORAGE}`;
export const DELETE_LOAN_FAILED = `Couldn't delete this loan. ${STORAGE}`;
export const DELETE_BILL_FAILED = `Couldn't delete this bill. ${STORAGE}`;
export const EXPORT_FAILED = `Couldn't export. ${STORAGE}`;
export const CALENDAR_EXPORT_FAILED = `Couldn't make the calendar file. ${STORAGE}`;
/** Under "Add to calendar", and in every event's notes. */
export const CALENDAR_EXPORT_NOTE =
  "Export again after you change plans; your calendar won't update on its own.";
export const DEMO_FAILED = `Couldn't load the sample data. ${STORAGE}`;
export const IMPORT_READ_FAILED = `Couldn't read your data to compare. ${STORAGE}`;
export const IMPORT_FAILED = "Couldn't import. Nothing was changed.";
/** Where something typed in is kept, said beside the form. `synced`: this device syncs. */
export const keptWhere = (what: string, synced: boolean): string =>
  synced ? `${what} is encrypted before it leaves this device.` : `${what} stays on this device.`;
/** What a delete reaches, for "This removes it from …". */
export const removedFrom = (synced: boolean): string =>
  synced ? "this device and every other one you sync" : "this device";

/** Added to "Replace your data?" on a device that syncs. */
export const IMPORT_SYNCS =
  "This device syncs, so your account and your other devices will change to match.";
export const FILE_READ_FAILED = "Couldn't open that file. Try choosing it again.";
