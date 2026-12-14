/**
 * Times on staff screens are the society's time, India time, whatever the
 * phone's own zone or locale.
 *
 * What would make these fail: UTC shown instead of IST; midnight or noon
 * shown as 0; a date past midnight IST left on the UTC day.
 */
import { istDateTimeLabel, istDayLabel } from '../src/lib/ist-time';

describe('istDateTimeLabel', () => {
  it.each([
    ['2026-12-14T15:35:00Z', 'Mon 14 Dec · 9:05 pm'],
    ['2026-12-14T19:00:00Z', 'Tue 15 Dec · 12:30 am'],
    ['2026-12-14T06:30:00Z', 'Mon 14 Dec · 12:00 pm'],
    ['2026-12-31T20:15:00Z', 'Fri 1 Jan · 1:45 am'],
  ])('%s is %s in India', (iso, label) => {
    expect(istDateTimeLabel(iso)).toBe(label);
  });

  it('is empty for a time it cannot read', () => {
    expect(istDateTimeLabel('not a date')).toBe('');
  });
});

describe('istDayLabel', () => {
  it.each([
    ['2026-12-12T06:00:00Z', '12 Dec'],
    ['2026-12-12T18:29:00Z', '12 Dec'],
    ['2026-12-12T18:30:00Z', '13 Dec'],
    ['2026-12-31T20:15:00Z', '1 Jan'],
  ])('%s is %s in India', (iso, label) => {
    expect(istDayLabel(iso)).toBe(label);
  });

  it('is empty for a time it cannot read', () => {
    expect(istDayLabel('soon')).toBe('');
  });
});
