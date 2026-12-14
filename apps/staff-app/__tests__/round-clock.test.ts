/**
 * The words and clock a guard reads on Patrol rounds.
 *
 * What would make these fail: the clock not zero-padding, losing the hours,
 * or running backwards for a phone whose clock is behind; a duration of 0
 * shown as "0 min"; the start time in UTC rather than India time.
 */
import { roundClock, roundStartLabel, tookWords } from '../src/lib/round-clock';

describe('roundClock', () => {
  const start = '2026-12-14T09:00:00.000Z';
  const at = (seconds: number) => new Date(Date.parse(start) + seconds * 1000);

  it.each([
    [0, '0:00'],
    [5, '0:05'],
    [65, '1:05'],
    [12 * 60 + 5, '12:05'],
    [3600 + 2 * 60 + 3, '1:02:03'],
    [10 * 3600, '10:00:00'],
  ])('%i seconds in reads %s', (seconds, clock) => {
    expect(roundClock(start, at(seconds))).toBe(clock);
  });

  it('never runs backwards when the phone is behind the server', () => {
    expect(roundClock(start, at(-30))).toBe('0:00');
  });
});

describe('tookWords', () => {
  it.each([
    [0, 'Took under a minute'],
    [1, 'Took 1 min'],
    [25, 'Took 25 min'],
    [65, 'Took 1 h 5 min'],
    [120, 'Took 2 h'],
  ])('%i minutes → %s', (min, words) => {
    expect(tookWords(min)).toBe(words);
  });

  it('says nothing for a round with no duration', () => {
    expect(tookWords(null)).toBeNull();
    expect(tookWords(undefined)).toBeNull();
  });
});

describe('roundStartLabel', () => {
  it.each([
    ['2026-12-14T15:35:00Z', 'Mon 14 Dec · 9:05 pm'],
    ['2026-12-14T19:00:00Z', 'Tue 15 Dec · 12:30 am'],
    ['2026-12-14T06:30:00Z', 'Mon 14 Dec · 12:00 pm'],
    ['2026-12-31T20:15:00Z', 'Fri 1 Jan · 1:45 am'],
  ])('%s is %s in India', (iso, label) => {
    expect(roundStartLabel(iso)).toBe(label);
  });

  it('is empty for a time it cannot read', () => {
    expect(roundStartLabel('not a date')).toBe('');
  });
});
