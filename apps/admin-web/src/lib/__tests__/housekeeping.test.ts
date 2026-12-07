/**
 * src/lib/housekeeping.ts — the admin Housekeeping page's statuses, counts
 * and paging.
 *
 * What would make these fail: counts taken from the first page of 20 (every
 * figure topped out at 20); a Next button that leads to an empty page and
 * calls it "no bookings"; Assign offered on a finished booking, or Complete
 * on one nobody has confirmed; re-assigning a booking under way setting it
 * back to Confirmed (the API writes whatever status it is sent).
 */
import { describe, expect, it } from 'vitest';

import {
  assignStatus,
  canAssign,
  canComplete,
  countLabel,
  hasNextPage,
  housekeepingStatusView,
} from '@/lib/housekeeping';

describe('housekeepingStatusView', () => {
  it('names and tones every status', () => {
    expect(housekeepingStatusView('PENDING')).toEqual({ label: 'Pending', tone: 'info' });
    expect(housekeepingStatusView('CONFIRMED').tone).toBe('info');
    expect(housekeepingStatusView('IN_PROGRESS')).toEqual({
      label: 'In progress',
      tone: 'progress',
    });
    expect(housekeepingStatusView('COMPLETED').tone).toBe('success');
    expect(housekeepingStatusView('CANCELLED').tone).toBe('neutral');
    expect(housekeepingStatusView('ON_HOLD')).toEqual({ label: 'On hold', tone: 'neutral' });
  });
});

describe('countLabel', () => {
  it('says "100+" when the count reached the fetch cap', () => {
    expect(countLabel(7, 100)).toBe('7');
    expect(countLabel(100, 100)).toBe('100+');
  });
});

describe('hasNextPage', () => {
  it('only when the page came back full', () => {
    expect(hasNextPage(20, 20)).toBe(true);
    expect(hasNextPage(19, 20)).toBe(false);
    expect(hasNextPage(0, 20)).toBe(false);
  });
});

describe('actions', () => {
  it('assigns anything not finished', () => {
    expect(['PENDING', 'CONFIRMED', 'IN_PROGRESS'].every(canAssign)).toBe(true);
    expect(canAssign('COMPLETED')).toBe(false);
    expect(canAssign('CANCELLED')).toBe(false);
  });

  it('completes only what was confirmed or started', () => {
    expect(canComplete('CONFIRMED')).toBe(true);
    expect(canComplete('IN_PROGRESS')).toBe(true);
    expect(canComplete('PENDING')).toBe(false);
    expect(canComplete('COMPLETED')).toBe(false);
  });
});

describe('assignStatus', () => {
  it('confirms a pending booking, and leaves one under way as it is', () => {
    expect(assignStatus('PENDING')).toBe('CONFIRMED');
    expect(assignStatus('CONFIRMED')).toBe('CONFIRMED');
    expect(assignStatus('IN_PROGRESS')).toBe('IN_PROGRESS');
  });
});
