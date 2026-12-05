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
