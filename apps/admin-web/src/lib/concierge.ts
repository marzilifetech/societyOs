/** The admin Concierge page's statuses and the one next step it offers. */
import type { StatusTone } from '@marzi/ui-core';

import { humanizeEnum } from '@/lib/display';

const TONE: Record<string, StatusTone> = {
  PENDING: 'info',
  ASSIGNED: 'info',
  ACCEPTED: 'info',
  IN_PROGRESS: 'progress',
  COMPLETED: 'success',
  CANCELLED: 'neutral',
};

export function conciergeStatusView(status: string): { label: string; tone: StatusTone } {
  return { label: humanizeEnum(status) || '—', tone: TONE[status] ?? 'neutral' };
}

const START = { status: 'IN_PROGRESS', label: 'Start' };
const NEXT: Record<string, { status: string; label: string }> = {
  PENDING: START,
  // Only PENDING could be started, so an assigned or accepted request had no
  // action at all.
  ASSIGNED: START,
  ACCEPTED: START,
  IN_PROGRESS: { status: 'COMPLETED', label: 'Complete' },
};

export function conciergeNextStep(status: string): { status: string; label: string } | null {
  return NEXT[status] ?? null;
}
