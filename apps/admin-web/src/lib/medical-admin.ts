/**
 * The admin Medical page: appointment statuses and counts, decided here,
 * apart from how they are drawn.
 */

import type { StatusTone } from '@marzi/ui-core';

import { humanizeEnum } from '@/lib/display';

/** Booked, confirmed or scheduled: the appointment is still to come. */
const UPCOMING = new Set(['SCHEDULED', 'BOOKED', 'CONFIRMED']);

const TONE: Record<string, StatusTone> = {
  COMPLETED: 'success',
  CANCELLED: 'neutral',
  NO_SHOW: 'warning',
};

export function appointmentStatusView(status: string): { label: string; tone: StatusTone } {
  const tone = UPCOMING.has(status) ? 'info' : (TONE[status] ?? 'neutral');
  return { label: humanizeEnum(status), tone };
}

export function appointmentCounts(appointments: { status: string }[]): {
  shown: number;
  completed: number;
  upcoming: number;
} {
  return {
    shown: appointments.length,
    completed: appointments.filter((a) => a.status === 'COMPLETED').length,
    upcoming: appointments.filter((a) => UPCOMING.has(a.status)).length,
  };
}

type Timed = { alertTime: string; resolvedAt?: string | null };

/** Minutes from an SOS to its resolution; null while it is open. */
export function resolutionMinutes(entry: Timed): number | null {
  if (!entry.resolvedAt) return null;
  return (new Date(entry.resolvedAt).getTime() - new Date(entry.alertTime).getTime()) / 60_000;
}

/** The average over resolved alerts only; null when none is resolved. */
export function averageResolutionMinutes(entries: Timed[]): number | null {
  const times = entries.map(resolutionMinutes).filter((m): m is number => m != null);
  if (!times.length) return null;
  return times.reduce((sum, m) => sum + m, 0) / times.length;
}

/** Within 5 minutes is good, within 10 slow, beyond that too slow. */
export function resolutionTone(minutes: number): StatusTone {
  if (minutes <= 5) return 'success';
  if (minutes <= 10) return 'progress';
  return 'danger';
}
