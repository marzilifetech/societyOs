import { passFacts, passNotice, passShareMessage } from '../src/utils/visitor';

const now = new Date('2026-12-07T10:00:00.000Z'); // 3:30 pm IST
const live = {
  name: 'Ravi Kumar',
  qrToken: 'K7Q2M9',
  status: 'EXPECTED',
  approvalStatus: 'APPROVED',
  createdAt: '2026-12-07T05:00:00.000Z',
  validUntil: '2026-12-07T13:00:00.000Z',
};

describe('passShareMessage', () => {
  it('who, the code, until when, and what to do with it', () => {
    expect(passShareMessage(live, now)).toBe(
      'Gate pass for Ravi Kumar\nCode: K7Q2M9\nValid until today, 6:30 pm\n\nShow this code at the gate.',
    );
  });
  it('says nothing about validity it does not know', () => {
    expect(passShareMessage({ ...live, name: null, validUntil: null }, now)).toBe(
      'Gate pass for your visitor\nCode: K7Q2M9\n\nShow this code at the gate.',
    );
  });
});

describe('passFacts', () => {
  it('only what is known, each time in words', () => {
    expect(
      passFacts(
        {
          ...live,
          phone: '+919876543210',
          purpose: 'Plumbing',
          vehicleNo: null,
          entryAt: '2026-12-07T06:00:00.000Z',
          exitAt: null,
        },
        now,
      ),
    ).toEqual([
      ['Phone', '+919876543210'],
      ['Purpose', 'Plumbing'],
      ['Invited', 'Today, 10:30 am'],
      ['Valid until', 'Today, 6:30 pm'],
      ['Checked in', 'Today, 11:30 am'],
    ]);
  });
  it('no "valid until" once the pass cannot be used', () => {
    const labels = passFacts({ ...live, status: 'CHECKED_OUT' }, now).map(([l]) => l);
    expect(labels).not.toContain('Valid until');
  });
});

describe('passNotice', () => {
  it('nothing while the pass works, or once the visit happened', () => {
    expect(passNotice(live, now.getTime())).toBeNull();
    expect(passNotice({ ...live, status: 'CHECKED_IN' }, now.getTime())).toBeNull();
  });
  it('why a pass still marked expected no longer works', () => {
    expect(passNotice({ ...live, approvalStatus: 'REJECTED' }, now.getTime())?.title).toBe(
      'Turned away',
    );
    expect(passNotice({ ...live, approvalStatus: 'LEFT_AT_SECURITY' }, now.getTime())?.title).toBe(
      'Left at security',
    );
    expect(
      passNotice({ ...live, validUntil: '2026-12-07T09:00:00.000Z' }, now.getTime())?.title,
    ).toBe('Pass expired');
  });
  it('a pass you cancelled says so', () => {
    expect(passNotice({ ...live, status: 'DENIED' }, now.getTime())?.title).toBe('Pass cancelled');
  });
});
