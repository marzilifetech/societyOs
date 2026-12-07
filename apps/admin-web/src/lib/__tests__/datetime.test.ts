/**
 * src/lib/datetime.ts — "today" and clock times on the society's clock.
 *
 * What would make these fail: taking today's date from toISOString(), which
 * is UTC — between midnight and 05:30 in India the canteen opened on
 * yesterday's menu and listed yesterday's pre-orders; or a pickup time drawn
 * in the browser's zone instead of the society's.
 */
import { describe, expect, it } from 'vitest';

import { formatCurrency, formatTime, societyDay } from '@/lib/datetime';

describe('societyDay', () => {
  it('is the calendar day in India, not in UTC', () => {
    // 00:30 IST on 8 Dec is still 7 Dec in UTC.
    expect(societyDay(new Date('2026-12-07T19:00:00Z'))).toBe('2026-12-08');
    expect(societyDay(new Date('2026-12-07T18:00:00Z'))).toBe('2026-12-07');
  });
});

describe('formatTime', () => {
  it('reads the time on the society clock', () => {
    expect(formatTime('2026-12-07T07:00:00Z')).toMatch(/^12:30\s?pm$/i);
  });

  it('is blank for a missing or broken value', () => {
    expect(formatTime(null)).toBe('');
    expect(formatTime('not a date')).toBe('');
  });
});

/**
 * What would make this fail: paise shown to one place ("₹1,240.5") — a
 * vendor order or canteen bill with paise read as a different amount.
 */
describe('formatCurrency', () => {
  it('shows whole rupees bare, and paise to two places', () => {
    expect(formatCurrency(8500000)).toBe('₹85,00,000');
    expect(formatCurrency(1240.5)).toBe('₹1,240.50');
    expect(formatCurrency(99.999)).toBe('₹100.00');
    expect(formatCurrency(null)).toBe('₹0');
  });
});
