import { formatWhen } from '@marzi/ui-core';

/**
 * A request's row is written in steps when it is raised, so its updatedAt
 * trails createdAt by a moment. A change inside this window is the raising
 * itself, not news.
 */
const RAISING_WINDOW_MS = 60_000;

/**
 * When a request last changed — "Today, 4:30 pm" — for its tracker's "Last
 * updated" row, or '' for no row: the request has not changed since it was
 * raised (the row would only repeat "Raised on"), or the date is missing or
 * unreadable.
 */
export function lastUpdatedLabel(
  createdAt: string | null | undefined,
  updatedAt: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!updatedAt) return '';
  const updated = new Date(updatedAt);
  if (Number.isNaN(updated.getTime())) return '';
  const created = createdAt ? new Date(createdAt).getTime() : Number.NaN;
  if (!Number.isNaN(created) && updated.getTime() - created <= RAISING_WINDOW_MS) return '';
  return formatWhen(updated, now);
}
