import { formatIstFriendly, istDayBounds } from './ist-time.util';

describe('formatIstFriendly', () => {
  // Service reminders used toLocaleString('en-IN') with no time zone, so a
  // server in UTC told residents a 10:30 visit was at 05:00.
  it('reads like a person would say it, in IST, on a UTC server', () => {
    expect(formatIstFriendly(new Date('2026-12-04T05:00:00Z'))).toBe('Fri, 4 Dec, 10:30 am');
  });

  it('is empty for a missing date', () => {
    expect(formatIstFriendly(null)).toBe('');
  });
});

describe('istDayBounds', () => {
  // Patrol rounds filtered a day with setHours() on the server's clock, which
  // is UTC: a round walked at 02:00 IST counted as the day before.
  it('spans midnight to midnight in India', () => {
    expect(istDayBounds('2026-12-07')).toEqual({
      gte: new Date('2026-12-06T18:30:00.000Z'),
      lt: new Date('2026-12-07T18:30:00.000Z'),
    });
  });

  it('refuses anything that is not a calendar day', () => {
    expect(istDayBounds('yesterday')).toBeNull();
    expect(istDayBounds('2026-13-40')).toBeNull();
    expect(istDayBounds('')).toBeNull();
  });
});
