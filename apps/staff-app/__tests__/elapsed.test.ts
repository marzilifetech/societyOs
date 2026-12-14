/**
 * "How long" in words, for a guard: how long a visitor has been inside, how
 * long a parcel has waited. What would make these fail: minutes shown as a
 * raw count past an hour; a two-day-old parcel read as "52 h"; a future or
 * unreadable time shown as a negative or NaN.
 */
import { elapsedWords } from '../src/lib/elapsed';

const now = new Date('2026-12-14T10:00:00Z');
const ago = (mins: number) => new Date(now.getTime() - mins * 60_000).toISOString();

it.each([
  [5, '5 min'],
  [59, '59 min'],
  [60, '1 h'],
  [95, '1 h 35 min'],
  [24 * 60, '1 d'],
  [52 * 60 + 10, '2 d 4 h'],
])('%i minutes → %p', (mins, words) => {
  expect(elapsedWords(ago(mins), now)).toBe(words);
});

it.each([
  ['under a minute', ago(0.5)],
  ['in the future', ago(-10)],
  ['unreadable', 'not a date'],
  ['missing', null],
])('%s → null', (_label, since) => {
  expect(elapsedWords(since, now)).toBeNull();
});
