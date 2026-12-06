import { addedLine, sortVisitors, visitorChip, visitorHref } from '../src/utils/visitor';

const NOW = Date.parse('2026-12-07T10:00:00.000Z');
const FUTURE = '2026-12-07T14:00:00.000Z';
const PAST = '2026-12-07T08:00:00.000Z';

describe('visitorChip', () => {
  it('someone at the gate waiting on you is amber and says so', () => {
    expect(visitorChip({ status: 'EXPECTED', approvalStatus: 'PENDING' }, NOW)).toEqual({
      label: 'Waiting for you',
      tone: 'progress',
    });
  });

  it('a live pass is blue: nothing is waiting on you', () => {
    expect(
      visitorChip({ status: 'EXPECTED', approvalStatus: 'APPROVED', validUntil: FUTURE }, NOW),
    ).toEqual({ label: 'Expected', tone: 'info' });
  });

  it('each settled state has the tone the design system gives it', () => {
    const tone = (v: Record<string, unknown>) => visitorChip(v, NOW).tone;
    expect(tone({ status: 'CHECKED_IN', approvalStatus: 'APPROVED' })).toBe('success');
    expect(tone({ status: 'CHECKED_OUT', approvalStatus: 'APPROVED' })).toBe('neutral');
    expect(tone({ status: 'DENIED' })).toBe('danger');
    expect(tone({ status: 'EXPECTED', approvalStatus: 'REJECTED' })).toBe('danger');
    expect(tone({ status: 'EXPECTED', approvalStatus: 'LEFT_AT_SECURITY' })).toBe('warning');
    expect(tone({ status: 'EXPECTED', approvalStatus: 'APPROVED', validUntil: PAST })).toBe(
      'neutral',
    );
    expect(tone({ status: 'SOMETHING_NEW', approvalStatus: 'APPROVED' })).toBe('neutral');
  });
});

describe('sortVisitors', () => {
  it('requests waiting on you first, then newest first; the input is untouched', () => {
    const list = [
      { id: 'old', createdAt: '2026-12-01T10:00:00.000Z', approvalStatus: 'APPROVED' },
      { id: 'new', createdAt: '2026-12-06T10:00:00.000Z', approvalStatus: 'APPROVED' },
      { id: 'gate', createdAt: '2026-11-30T10:00:00.000Z', approvalStatus: 'PENDING' },
    ];
    expect(sortVisitors(list).map((v) => v.id)).toEqual(['gate', 'new', 'old']);
    expect(list.map((v) => v.id)).toEqual(['old', 'new', 'gate']);
  });
});

describe('visitorHref', () => {
  it('a request waiting on you opens the decision; anything else opens the pass', () => {
    expect(visitorHref({ id: 'v1', status: 'EXPECTED', approvalStatus: 'PENDING' })).toBe(
      '/visitor/review/v1',
    );
    expect(visitorHref({ id: 'v1', status: 'EXPECTED', approvalStatus: 'APPROVED' })).toBe(
      '/visitor/v1',
    );
  });
  it('a request the gate already settled opens the pass, not a decision', () => {
    expect(visitorHref({ id: 'v1', status: 'CHECKED_IN', approvalStatus: 'PENDING' })).toBe(
      '/visitor/v1',
    );
  });
});

describe('addedLine', () => {
  const now = new Date('2026-12-07T10:00:00.000Z'); // 3:30 PM IST
  it('reads as a sentence today and yesterday', () => {
    expect(addedLine('2026-12-07T05:00:00.000Z', now)).toBe('Added today, 10:30 am');
    expect(addedLine('2026-12-06T05:00:00.000Z', now)).toBe('Added yesterday, 10:30 am');
  });
  it('an earlier day keeps its weekday capitalised', () => {
    expect(addedLine('2026-12-02T05:00:00.000Z', now)).toBe('Added on Wed, 2 Dec, 10:30 am');
  });
  it('nothing when the date is missing or does not parse', () => {
    expect(addedLine(null, now)).toBeNull();
    expect(addedLine('nope', now)).toBeNull();
  });
});
