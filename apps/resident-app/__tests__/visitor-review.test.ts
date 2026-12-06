import { arrivedLine, decisionToast } from '../src/utils/visitor';

describe('arrivedLine', () => {
  const now = new Date('2026-12-07T10:00:00.000Z'); // 3:30 pm IST
  it('when, and how long they have been waiting', () => {
    expect(arrivedLine('2026-12-07T09:50:00.000Z', now)).toBe(
      'Arrived today, 3:20 pm · 10 min ago',
    );
    expect(arrivedLine('2026-12-07T09:59:40.000Z', now)).toBe('Arrived today, 3:29 pm · just now');
  });
  it('nothing without a time', () => {
    expect(arrivedLine(undefined, now)).toBeNull();
  });
});

describe('decisionToast', () => {
  it('your decision applied: success, saying what the gate does next', () => {
    expect(decisionToast({ decision: 'APPROVED', applied: true })).toEqual({
      tone: 'success',
      message: 'Entry approved. Security has been notified to let them in.',
    });
    expect(decisionToast({ decision: 'REJECTED', applied: true }).message).toBe(
      'Entry denied. Security has been notified to deny entry.',
    );
  });
  it('someone decided first: a warning that names what won', () => {
    expect(decisionToast({ decision: 'APPROVED', applied: false })).toEqual({
      tone: 'warning',
      message: "Already decided. This visitor was already approved, so your choice wasn't applied.",
    });
  });
  it('a reply without the flag counts as applied', () => {
    expect(decisionToast({ decision: 'LEFT_AT_SECURITY' }).tone).toBe('success');
  });
});
