/** The admin Audit log: its query to GET /admin/audit-logs, and its labels. */
import { fromDateTimeLocalValue } from '@/lib/datetime';
import { humanizeEnum } from '@/lib/display';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** 00:00 of a society day, as an instant; null if it is not a day. */
function dayStart(day: string | undefined): number | null {
  if (!day || !DAY.test(day)) return null;
  const iso = fromDateTimeLocalValue(`${day}T00:00`);
  return iso ? new Date(iso).getTime() : null;
}

export function auditQuery(f: {
  take: number;
  cursor?: string | null;
  /** A user id: who did it. */
  actorId?: string | null;
  /** Part of the action code; the API matches it ignoring case. */
  action?: string;
  /** The record kind, exactly (ignoring case). */
  entity?: string;
  /** Society days, YYYY-MM-DD, both included. */
  from?: string;
  to?: string;
}): string {
  const q = new URLSearchParams({ take: String(f.take) });
  if (f.cursor) q.set('cursor', f.cursor);
  if (f.actorId) q.set('adminId', f.actorId);
  const action = f.action?.trim();
  if (action) q.set('action', action);
  const entity = f.entity?.trim();
  if (entity) q.set('entity', entity);
  const from = dayStart(f.from);
  if (from !== null) q.set('from', new Date(from).toISOString());
  // The API compares with `lte`: the last millisecond of the day.
  const to = dayStart(f.to);
  if (to !== null) q.set('to', new Date(to + 86_400_000 - 1).toISOString());
  return q.toString();
}

/** "STAFF_TRANSFERRED", "deny", "resident.approve" as words. */
export function auditActionLabel(action: string): string {
  return humanizeEnum(action.replace(/[.:-]/g, '_')) || action;
}
