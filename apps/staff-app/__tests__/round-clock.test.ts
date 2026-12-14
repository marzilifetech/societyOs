/**
 * The words and clock a guard reads on Patrol rounds.
 *
 * What would make these fail: the clock not zero-padding, losing the hours,
 * or running backwards for a phone whose clock is behind; a duration of 0
 * shown as "0 min".
 */
import { roundClock, tookWords } from '../src/lib/round-clock';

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
