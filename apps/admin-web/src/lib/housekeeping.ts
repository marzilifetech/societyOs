/**
 * The admin Housekeeping page's rules. `GET /housekeeping` pages 20 at a time
 * (100 at most) and the client drops the page totals, so counts come from a
 * capped fetch per status and Next shows only after a full page.
 */
import type { StatusTone } from '@marzi/ui-core';

import { humanizeEnum } from '@/lib/display';

const TONE: Record<string, StatusTone> = {
  PENDING: 'info',
  CONFIRMED: 'info',
  IN_PROGRESS: 'progress',
  COMPLETED: 'success',
  CANCELLED: 'neutral',
};

export function housekeepingStatusView(status: string): { label: string; tone: StatusTone } {
  return { label: humanizeEnum(status) || '—', tone: TONE[status] ?? 'neutral' };
}

/** "7", or "100+" when the fetch came back full and there may be more. */
export function countLabel(count: number, cap: number): string {
  return count >= cap ? `${cap}+` : String(count);
}

export function hasNextPage(rowsOnPage: number, pageSize: number): boolean {
  return rowsOnPage > 0 && rowsOnPage >= pageSize;
}

export function canAssign(status: string): boolean {
  return status !== 'COMPLETED' && status !== 'CANCELLED';
}

export function canComplete(status: string): boolean {
  return status === 'CONFIRMED' || status === 'IN_PROGRESS';
}

/**
 * The status sent with an assignment. The API writes whatever it is sent, so
 * always sending CONFIRMED set a booking under way back to Confirmed.
 */
export function assignStatus(status: string): string {
  return status === 'PENDING' ? 'CONFIRMED' : status;
}
