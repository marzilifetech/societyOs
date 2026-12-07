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
