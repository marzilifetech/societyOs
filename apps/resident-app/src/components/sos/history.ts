import { formatWhen, type StatusTone } from '@marzi/ui-core';

import { durationLabel } from '../../utils/sos';

export const SOS_HISTORY_KEY = ['sos-history'] as const;

/** One row of GET /sos/history: the resident's own alerts, newest first. */
export type SosHistoryItem = {
  id: string;
  status: string;
  note?: string | null;
  createdAt: string;
  /** Resolved: how long it stayed open. Otherwise: how long until a responder answered. */
  durationSec?: number | null;
};

const STATUS: Record<string, { tone: StatusTone; label: string }> = {
  ACTIVE: { tone: 'danger', label: 'Waiting for a response' },
  ACKNOWLEDGED: { tone: 'progress', label: 'Help on the way' },
  RESOLVED: { tone: 'success', label: 'Resolved' },
  FALSE_ALARM: { tone: 'neutral', label: 'Cancelled' },
};

/** A status in words. An unknown one is never shown as its code. */
export function sosStatus(status: string): { tone: StatusTone; label: string } {
  return STATUS[status] ?? { tone: 'neutral', label: 'Status unknown' };
}

/** Still waiting or being answered: the resident can close it. */
export const isOpen = (a: SosHistoryItem) => a.status === 'ACTIVE' || a.status === 'ACKNOWLEDGED';

/** How long it took, in words — only where there is a time and it means something. */
export function sosDetail(a: SosHistoryItem): string | null {
  if (a.durationSec == null) return null;
  const took = durationLabel(a.durationSec * 1000);
  if (a.status === 'RESOLVED') return `Closed after ${took}`;
  if (a.status === 'ACKNOWLEDGED') return `Answered in ${took}`;
  return null;
}

/** When it was sent, as "Today, 4:30 PM" or a date. */
export function sentWhen(a: SosHistoryItem): string {
  const d = new Date(a.createdAt);
  return Number.isNaN(d.getTime()) ? 'Date unknown' : formatWhen(d);
}
