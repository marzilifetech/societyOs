/**
 * src/lib/document-requests.ts — the admin Document requests page.
 *
 * What would make these fail: a request in READY (a real status) shown as
 * Pending or left with no action; a closed request offered "Mark delivered";
 * a link that is not a web address saved for the resident to open; the
 * "needed by" day read as UTC, so a request due today in India reads as
 * overdue in the evening.
 */
import { describe, expect, it } from 'vitest';

import {
  deliverErrors,
  docRequestStatusView,
  isOpenRequest,
  neededByView,
} from '@/lib/document-requests';

const NOW = new Date('2026-12-07T15:00:00Z'); // 20:30 IST, 7 Dec

describe('docRequestStatusView', () => {
  it('names and tones every DocumentRequestStatus', () => {
    expect(
      ['PENDING', 'PROCESSING', 'READY', 'DELIVERED', 'REJECTED'].map(docRequestStatusView),
    ).toEqual([
      { label: 'New', tone: 'info' },
      { label: 'Being prepared', tone: 'progress' },
      { label: 'Ready', tone: 'progress' },
      { label: 'Delivered', tone: 'success' },
      { label: 'Turned down', tone: 'neutral' },
    ]);
  });
});

describe('isOpenRequest', () => {
  it('is open until delivered or turned down', () => {
    expect(['PENDING', 'PROCESSING', 'READY'].every(isOpenRequest)).toBe(true);
    expect(isOpenRequest('DELIVERED')).toBe(false);
    expect(isOpenRequest('REJECTED')).toBe(false);
  });
});

describe('deliverErrors', () => {
  it('takes no link, or a web address', () => {
    expect(deliverErrors({ link: '' })).toEqual({});
    expect(deliverErrors({ link: 'https://files.example.in/noc.pdf' })).toEqual({});
    expect(deliverErrors({ link: 'noc.pdf' }).link).toBeTruthy();
    expect(deliverErrors({ link: 'javascript:alert(1)' }).link).toBeTruthy();
  });
});

describe('neededByView', () => {
  it('reads the day in society time', () => {
    expect(neededByView('2026-12-07T00:00:00.000Z', NOW)).toEqual({
      label: 'Needed today',
      overdue: false,
    });
    expect(neededByView('2026-12-06T00:00:00.000Z', NOW)?.overdue).toBe(true);
    expect(neededByView('2026-12-09T00:00:00.000Z', NOW)?.overdue).toBe(false);
  });

  it('is null without a day', () => {
    expect(neededByView(null, NOW)).toBeNull();
  });
});
