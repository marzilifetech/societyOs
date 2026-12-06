/**
 * The Notice board's pure helpers.
 *
 * What would make these fail: a poll nobody has voted in showing "NaN%";
 * shares that do not follow the counts; a poll closing within the hour
 * reading "Closes in 0 days".
 */
import { closesIn, pollResults } from '../src/lib/notice-board';

const NOW = new Date('2026-12-04T10:00:00.000Z');

describe('pollResults', () => {
  it('gives every option 0% when nobody has voted yet', () => {
    const r = pollResults({
      totalVotes: 0,
      options: [
        { id: 'a', label: 'Yes', votes: 0 },
        { id: 'b', label: 'No', votes: 0 },
      ],
    });
    expect(r.map((o) => o.percent)).toEqual([0, 0]);
  });

  it('rounds each share to a whole percent', () => {
    const r = pollResults({
      totalVotes: 3,
      options: [
        { id: 'a', label: 'Yes', votes: 2 },
        { id: 'b', label: 'No', votes: 1 },
      ],
    });
    expect(r.map((o) => o.percent)).toEqual([67, 33]);
  });
});

describe('closesIn', () => {
  const at = (h: number) => new Date(NOW.getTime() + h * 3_600_000).toISOString();
  it('reads as people say it', () => {
    expect(closesIn(at(0.5), NOW)).toBe('Closes today');
    expect(closesIn(at(20), NOW)).toBe('Closes tomorrow');
    expect(closesIn(at(71), NOW)).toBe('Closes in 3 days');
    expect(closesIn(undefined, NOW)).toBe('');
  });
});
