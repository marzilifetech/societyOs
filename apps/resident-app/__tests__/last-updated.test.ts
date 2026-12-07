/**
 * src/utils/last-updated.ts — when a request last changed, for its tracker.
 *
 * What would make these fail: a "Last updated" that only repeats "Raised on"
 * (the row is written in steps, so updatedAt trails createdAt by a moment);
 * an unreadable or missing date shown as "Invalid Date" instead of no row; a
 * time not in India's clock and words ("Today, 4:30 pm").
 */
import { lastUpdatedLabel } from '../src/utils/last-updated';

const NOW = new Date('2026-12-07T11:00:00.000Z'); // 4:30 pm IST

it('a request changed since it was raised says when, in words', () => {
  expect(lastUpdatedLabel('2026-12-05T05:00:00.000Z', '2026-12-07T09:15:00.000Z', NOW)).toBe(
    'Today, 2:45 pm',
  );
});

it('yesterday reads as yesterday', () => {
  expect(lastUpdatedLabel('2026-12-01T05:00:00.000Z', '2026-12-06T14:00:00.000Z', NOW)).toBe(
    'Yesterday, 7:30 pm',
  );
});

it('a request untouched since it was raised has no row', () => {
  expect(lastUpdatedLabel('2026-12-07T09:00:00.000Z', '2026-12-07T09:00:00.000Z', NOW)).toBe('');
  // Written a moment after it was created: still the raising itself.
  expect(lastUpdatedLabel('2026-12-07T09:00:00.000Z', '2026-12-07T09:00:30.000Z', NOW)).toBe('');
});

it('a missing or unreadable date has no row', () => {
  expect(lastUpdatedLabel('2026-12-07T09:00:00.000Z', undefined, NOW)).toBe('');
  expect(lastUpdatedLabel('2026-12-07T09:00:00.000Z', null, NOW)).toBe('');
  expect(lastUpdatedLabel('2026-12-07T09:00:00.000Z', 'not a date', NOW)).toBe('');
  expect(lastUpdatedLabel(undefined, '2026-12-07T09:00:00.000Z', NOW)).toBe('Today, 2:30 pm');
});
