/** The admin Travel pauses page: statuses and counts. */
import type { StatusTone } from '@marzi/ui-core';

import { humanizeEnum } from '@/lib/display';

const VIEW: Record<string, { label: string; tone: StatusTone }> = {
  PENDING: { label: 'Waiting for approval', tone: 'info' },
  ACTIVE: { label: 'Active', tone: 'success' },
  COMPLETED: { label: 'Back home', tone: 'neutral' },
  // Rejecting sets CANCELLED too.
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

export function travelStatusView(status: string): { label: string; tone: StatusTone } {
  return VIEW[status] ?? { label: humanizeEnum(status) || '—', tone: 'neutral' };
}

export function travelCounts(pauses: { status: string }[]): {
  waiting: number;
  active: number;
  total: number;
} {
  return {
    waiting: pauses.filter((p) => p.status === 'PENDING').length,
    active: pauses.filter((p) => p.status === 'ACTIVE').length,
    total: pauses.length,
  };
}
