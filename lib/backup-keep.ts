/*
 * Kept apart from backup.ts (the file validator) so that repo.ts, which
 * every page loads, doesn't bring the validator with it.
 */

/**
 * A backup made before subscriptions existed has no subscriptions section.
 * Importing it replaces everything else and leaves the user's own
 * subscriptions as they are. A section that's there, even an empty one,
 * replaces them like the rest.
 */
export function keepsSubscriptions(data: { subscriptions?: unknown }): boolean {
  return data.subscriptions === undefined;
}

/**
 * The same for the statement tables: a backup made before Import a
 * statement has no transactions or dismissals section, and importing it
 * leaves the ones stored here as they are.
 */
export function keepsTransactions(data: { transactions?: unknown }): boolean {
  return data.transactions === undefined;
}

export function keepsDismissals(data: { watchdogDismissals?: unknown }): boolean {
  return data.watchdogDismissals === undefined;
}

/** And for loans and bills: a backup made before them leaves yours alone. */
export function keepsDebts(data: { debts?: unknown }): boolean {
  return data.debts === undefined;
}

export function keepsBills(data: { bills?: unknown }): boolean {
  return data.bills === undefined;
}
