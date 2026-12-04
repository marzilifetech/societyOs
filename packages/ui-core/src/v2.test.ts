/**
 * ui-core v2: the platform-free behaviour every screen shares.
 *
 * - One answer to "what state is this screen in?" — loading, refreshing,
 *   error, offline, empty, stale or ready. Screens used to show failed loads as
 *   empty lists (AUDIT R-45) because each decided for itself.
 * - Indian formats, in IST, whatever timezone the device or server is in.
 * - Words for statuses, so a resident reads "In progress", not IN_PROGRESS.
 */

import { minTarget, pressableA11y } from './a11y';
import { resolveAsyncState } from './async-state';
import { flatLabel, formatINR, formatWhen, maskPhone } from './format';
import { statusLabel } from './status';

describe('resolveAsyncState', () => {
  const base = { isLoading: false, isFetching: false, isError: false, data: [1] as unknown };

  it('is loading only before anything has arrived', () => {
    expect(resolveAsyncState({ ...base, isLoading: true, data: undefined })).toBe('loading');
  });

  it('refreshes over data that is already on screen, never blanking it', () => {
    expect(resolveAsyncState({ ...base, isFetching: true })).toBe('refreshing');
  });

  it('shows an error, not an empty list, when the first load failed', () => {
    expect(resolveAsyncState({ ...base, isError: true, data: undefined })).toBe('error');
  });

  it('keeps showing the last good data, marked stale, when a refresh fails', () => {
    expect(resolveAsyncState({ ...base, isError: true })).toBe('stale');
  });

  it('says offline instead of error when the device has no connection', () => {
    expect(
      resolveAsyncState({ ...base, isError: true, data: undefined }, { isOffline: true }),
    ).toBe('offline');
  });

  it('is empty only after a successful load with nothing in it', () => {
    expect(resolveAsyncState({ ...base, data: [] })).toBe('empty');
    expect(
      resolveAsyncState(
        { ...base, data: { items: [] } },
        { isEmpty: (d) => !(d as { items: unknown[] }).items.length },
      ),
    ).toBe('empty');
    expect(resolveAsyncState(base)).toBe('ready');
  });
});

describe('Indian formats', () => {
  it('groups rupees the Indian way, without paise when they are zero', () => {
    expect(formatINR(125000)).toBe('₹1,25,000');
    expect(formatINR(1250.5)).toBe('₹1,250.50');
    expect(formatINR(0)).toBe('₹0');
    expect(formatINR(-300)).toBe('−₹300');
  });

  it('says "Today" and "Yesterday" in IST, on a server in UTC', () => {
    const now = new Date('2026-12-04T10:00:00+05:30');
    expect(formatWhen(new Date('2026-12-04T16:30:00+05:30'), now)).toBe('Today, 4:30 pm');
    expect(formatWhen(new Date('2026-12-04T00:10:00+05:30'), now)).toBe('Today, 12:10 am');
    expect(formatWhen(new Date('2026-12-03T21:05:00+05:30'), now)).toBe('Yesterday, 9:05 pm');
    expect(formatWhen(new Date('2026-11-28T09:00:00+05:30'), now)).toBe('Sat, 28 Nov, 9:00 am');
    expect(formatWhen(new Date('2025-11-28T09:00:00+05:30'), now)).toBe('28 Nov 2025, 9:00 am');
  });

  it('masks a phone number to its last five digits', () => {
    expect(maskPhone('+919876543210')).toBe('+91 ••••• 43210');
    expect(maskPhone('9876543210')).toBe('••••• 43210');
  });

  it('labels a flat as block-number', () => {
    expect(flatLabel({ block: 'B', number: '101' })).toBe('B-101');
    expect(flatLabel({ number: '12' })).toBe('12');
    expect(flatLabel(null)).toBe('');
  });
});

describe('statusLabel', () => {
  it('turns a status code into words, sentence case', () => {
    expect(statusLabel('request', 'IN_PROGRESS')).toBe('In progress');
    expect(statusLabel('visitor', 'LEFT_AT_SECURITY')).toBe('Left at security');
  });

  it('falls back to readable words for a status the app does not know yet', () => {
    expect(statusLabel('request', 'AWAITING_PARTS')).toBe('Awaiting parts');
  });
});

describe('a11y', () => {
  it('gives every pressable the touch target of the active scale', () => {
    expect(minTarget('default')).toBe(48);
    expect(minTarget('senior')).toBe(56);
  });

  it('builds role, name and state for a pressable', () => {
    expect(pressableA11y({ label: 'Approve visitor', disabled: true, busy: false })).toEqual({
      accessibilityRole: 'button',
      accessibilityLabel: 'Approve visitor',
      accessibilityState: { disabled: true, busy: false },
    });
  });
});
