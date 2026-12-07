/**
 * src/lib/pest-control.ts — scheduling pest control from the admin console.
 *
 * What would make these fail: the picked time read in the browser's zone
 * (an admin abroad booked the wrong hour); a job booked in the past or with
 * no areas; filtering on IN_PROGRESS, which the API never sets (a job is
 * SCHEDULED, COMPLETED or CANCELLED); a closed job offered actions.
 */
import { describe, expect, it } from 'vitest';

import {
  EMPTY_PEST_JOB,
  isOpen,
  PEST_STATUSES,
  pestJobErrors,
  pestJobPayload,
  pestStatusView,
} from '@/lib/pest-control';

const NOW = new Date('2026-12-07T06:00:00Z'); // 11:30 IST

describe('pestStatusView', () => {
  it('covers exactly the API’s statuses', () => {
    expect(PEST_STATUSES).toEqual(['SCHEDULED', 'COMPLETED', 'CANCELLED']);
    expect(pestStatusView('SCHEDULED')).toEqual({ label: 'Scheduled', tone: 'info' });
    expect(pestStatusView('COMPLETED').tone).toBe('success');
    expect(pestStatusView('CANCELLED').tone).toBe('neutral');
  });

  it('acts only on a scheduled job', () => {
    expect(isOpen('SCHEDULED')).toBe(true);
    expect(isOpen('COMPLETED')).toBe(false);
    expect(isOpen('CANCELLED')).toBe(false);
  });
});

describe('pestJobErrors', () => {
  const ok = { ...EMPTY_PEST_JOB, when: '2026-12-09T10:00', areas: 'Basement, Gardens' };

  it('accepts a future time with at least one area', () => {
    expect(pestJobErrors(ok, NOW)).toEqual({});
  });

  it('needs a time, in the future on the society clock', () => {
    expect(pestJobErrors({ ...ok, when: '' }, NOW).when).toBeDefined();
    expect(pestJobErrors({ ...ok, when: '2026-12-07T11:00' }, NOW).when).toBeDefined();
    expect(pestJobErrors({ ...ok, when: '2026-12-07T12:00' }, NOW)).toEqual({});
  });

  it('needs an area', () => {
    expect(pestJobErrors({ ...ok, areas: ' , ' }, NOW).areas).toBeDefined();
  });
});

describe('pestJobPayload', () => {
  it('sends society time as an instant, and a list of areas', () => {
    expect(
      pestJobPayload({
        type: 'RODENT',
        when: '2026-12-09T10:00',
        areas: 'Basement, , Gardens',
        notes: ' ',
      }),
    ).toEqual({
      type: 'RODENT',
      scheduledAt: '2026-12-09T04:30:00.000Z',
      areas: ['Basement', 'Gardens'],
    });
  });
});
