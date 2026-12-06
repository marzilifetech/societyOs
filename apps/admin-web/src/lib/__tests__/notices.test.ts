/**
 * The admin Notices page's rules, kept out of the page so they can be pinned.
 *
 * What would make these fail: the Unpin button calling PATCH /notices/:id/pin
 * again (it did — the backend's pin always sets isPinned=true, so a pinned
 * notice could never be unpinned); an expiry date that takes the notice down
 * at 5:30 am on the day the admin chose instead of at the end of it; a
 * category printed as its enum code; a push confirmation that does not say
 * who it goes to and when.
 */
import { describe, expect, it } from 'vitest';

import {
  NOTICE_CATEGORIES,
  categoryLabel,
  expiryDateInput,
  noticeExpiry,
  pinAction,
  pushPayload,
  pushSummary,
} from '@/lib/notices';

describe('pinAction', () => {
  it('unpins a pinned notice through the unpin route', () => {
    expect(pinAction({ id: 'n1', isPinned: true })).toEqual({
      path: '/notices/n1/unpin',
      label: 'Unpin',
      done: 'Notice unpinned',
    });
  });

  it('pins an unpinned notice', () => {
    expect(pinAction({ id: 'n1', isPinned: false })).toEqual({
      path: '/notices/n1/pin',
      label: 'Pin to top',
      done: 'Notice pinned to the top',
    });
  });
});

describe('expiry', () => {
  it('keeps a notice up until the end of the chosen day in India', () => {
    expect(noticeExpiry('2026-12-10')).toBe('2026-12-10T23:59:59+05:30');
  });

  it('sends no expiry when none was chosen', () => {
    expect(noticeExpiry('')).toBeUndefined();
  });

  it('shows a stored expiry as the India date it ends on, for the date field', () => {
    // 23:59:59 IST on 10 Dec is 18:29:59 UTC the same day.
    expect(expiryDateInput('2026-12-10T18:29:59.000Z')).toBe('2026-12-10');
    // An old notice stored at UTC midnight came down at 5:30 am IST that day.
    expect(expiryDateInput('2026-12-10T00:00:00.000Z')).toBe('2026-12-10');
    expect(expiryDateInput(null)).toBe('');
  });
});

describe('categories', () => {
  it('are the five the backend accepts, in words', () => {
    expect(NOTICE_CATEGORIES).toEqual(['GENERAL', 'MAINTENANCE', 'EVENT', 'EMERGENCY', 'FINANCE']);
    expect(categoryLabel('MAINTENANCE')).toBe('Maintenance');
    expect(categoryLabel(undefined)).toBe('General');
  });
});

describe('push', () => {
  const form = {
    title: '  Water off  ',
    body: ' Sunday 10–2 ',
    targetType: 'ALL' as const,
    targetIds: '',
    scheduledAt: '',
  };

  it('sends trimmed text to everyone, now, with no stray fields', () => {
    expect(pushPayload(form)).toEqual({
      title: 'Water off',
      body: 'Sunday 10–2',
      targetType: 'ALL',
    });
    expect(pushSummary(form)).toBe('Send “Water off” to all residents now?');
  });

  it('names the blocks and the time for a scheduled send', () => {
    const scheduled = {
      ...form,
      targetType: 'BLOCK' as const,
      targetIds: 'A, B ,',
      scheduledAt: '2026-12-05T18:00',
    };
    const payload = pushPayload(scheduled);
    expect(payload.targetIds).toEqual(['A', 'B']);
    expect(typeof payload.scheduledAt).toBe('string');
    expect(pushSummary(scheduled)).toMatch(/^Send “Water off” to blocks A, B at .+\?$/);
  });
});
