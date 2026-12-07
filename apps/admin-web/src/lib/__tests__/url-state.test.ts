import { describe, expect, it } from 'vitest';

import { readParam, withParam } from '@/lib/url-state';

/**
 * A list's filter lives in the URL, so a reload, a bookmark, a shared link or
 * Back from a detail page shows the same view the admin left.
 *
 * What would make these fail: a filter value from the URL used without
 * checking it is one the page offers (it goes straight into an API query);
 * the default view carrying a redundant `?status=ALL`; other parameters
 * dropped when one changes.
 */
const STATUSES = ['ALL', 'OPEN', 'RESOLVED'] as const;

describe('readParam', () => {
  it('reads an offered value', () => {
    expect(readParam(new URLSearchParams('status=OPEN'), 'status', 'ALL', STATUSES)).toBe('OPEN');
  });

  it('falls back when the parameter is missing, empty or not offered', () => {
    expect(readParam(new URLSearchParams(''), 'status', 'ALL', STATUSES)).toBe('ALL');
    expect(readParam(new URLSearchParams('status='), 'status', 'ALL', STATUSES)).toBe('ALL');
    expect(readParam(new URLSearchParams('status=DROP%20TABLE'), 'status', 'ALL', STATUSES)).toBe(
      'ALL',
    );
    expect(readParam(null, 'status', 'ALL', STATUSES)).toBe('ALL');
  });
});

describe('withParam', () => {
  it('sets the value, keeping the other parameters', () => {
    expect(withParam('tab=staff', 'status', 'OPEN', 'ALL')).toBe('?tab=staff&status=OPEN');
  });

  it('drops the parameter for the default, so the plain URL is the default view', () => {
    expect(withParam('status=OPEN', 'status', 'ALL', 'ALL')).toBe('');
    expect(withParam('status=OPEN&tab=staff', 'status', 'ALL', 'ALL')).toBe('?tab=staff');
  });

  it('replaces rather than repeats', () => {
    expect(withParam('status=OPEN', 'status', 'RESOLVED', 'ALL')).toBe('?status=RESOLVED');
  });
});
