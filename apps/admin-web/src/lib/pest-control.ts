/** Scheduling pest control from the admin console. */
import type { StatusTone } from '@marzi/ui-core';

import { fromDateTimeLocalValue } from '@/lib/datetime';
import { humanizeEnum } from '@/lib/display';

/** The DTO's PestControlType. */
export const PEST_TYPES = ['GENERAL', 'MOSQUITO', 'COCKROACH', 'RODENT', 'TERMITE'] as const;

/** PestControlSchedule.status. IN_PROGRESS was offered and is never set. */
export const PEST_STATUSES = ['SCHEDULED', 'COMPLETED', 'CANCELLED'] as const;

const TONE: Record<string, StatusTone> = {
  SCHEDULED: 'info',
  COMPLETED: 'success',
  CANCELLED: 'neutral',
};

export function pestStatusView(status: string): { label: string; tone: StatusTone } {
  return { label: humanizeEnum(status) || '—', tone: TONE[status] ?? 'neutral' };
}

export function isOpen(status: string): boolean {
  return status === 'SCHEDULED';
}

export interface PestJobForm {
  type: string;
  /** A `datetime-local` value, read as society time. */
  when: string;
  /** Comma-separated. */
  areas: string;
  notes: string;
}

export const EMPTY_PEST_JOB: PestJobForm = { type: 'GENERAL', when: '', areas: '', notes: '' };

const splitAreas = (areas: string) =>
  areas
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export function pestJobErrors(
  form: PestJobForm,
  now: Date = new Date(),
): Partial<Record<'when' | 'areas', string>> {
  const errors: Partial<Record<'when' | 'areas', string>> = {};
  const at = fromDateTimeLocalValue(form.when);
  if (!at) errors.when = 'Choose a day and time.';
  else if (new Date(at).getTime() <= now.getTime()) errors.when = 'Choose a time from now on.';
  if (!splitAreas(form.areas).length) errors.areas = 'Name at least one area, like Basement.';
  return errors;
}

export function pestJobPayload(form: PestJobForm) {
  const notes = form.notes.trim();
  return {
    type: form.type,
    // Society time. `new Date(value)` read it in the browser's zone.
    scheduledAt: fromDateTimeLocalValue(form.when),
    areas: splitAreas(form.areas),
    ...(notes ? { notes } : {}),
  };
}
