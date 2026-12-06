/**
 * src/lib/visitors.ts — what the admin Visitors page shows for each visitor
 * and which actions it offers, decided apart from how it is drawn.
 *
 * What would make these fail: someone at the gate waiting on an answer shown
 * in a calm colour; Check in offered for a visitor still waiting for the
 * resident's approval (the gate would let them in unapproved); a status the
 * page does not know drawn blank instead of as words; a search that misses
 * the host's name or a phone number; counts that disagree with the list.
 */
import { describe, expect, it } from 'vitest';

import {
  filterVisitors,
  visitorActions,
  visitorApprovalView,
  visitorCounts,
  visitorStatusView,
  visitorsQuery,
  visitTimes,
  type AdminVisitor,
} from '@/lib/visitors';

const v = (over: Partial<AdminVisitor>): AdminVisitor =>
  ({
    id: 'v1',
    name: 'Ravi Kumar',
    phone: '9876543210',
    purpose: 'Plumber',
    status: 'PENDING',
    qrToken: 'qr1',
    approvalStatus: null,
    resident: { name: 'Asha Rao', unit: { tower: 'B', flatNumber: '204' } },
    ...over,
  }) as AdminVisitor;

describe('visitorStatusView', () => {
  it('names each status in words with a status tone', () => {
    expect(visitorStatusView('CHECKED_IN')).toEqual({ label: 'Inside', tone: 'success' });
    expect(visitorStatusView('PENDING')).toEqual({ label: 'Expected', tone: 'info' });
    expect(visitorStatusView('DENIED')).toEqual({ label: 'Denied', tone: 'danger' });
    expect(visitorStatusView('CHECKED_OUT').tone).toBe('neutral');
  });

  it('reads an unknown status as words, never blank', () => {
    expect(visitorStatusView('AT_RECEPTION')).toEqual({ label: 'At reception', tone: 'neutral' });
  });
});

describe('visitorApprovalView', () => {
  it('shows someone waiting on the resident in the amber of “in progress”', () => {
    expect(visitorApprovalView('PENDING')).toEqual({ label: 'Needs approval', tone: 'progress' });
  });

  it('treats no approval status as pre-approved by the resident', () => {
    expect(visitorApprovalView(null)).toEqual({ label: 'Approved', tone: 'success' });
  });

  it('names a delivery left at security', () => {
    expect(visitorApprovalView('LEFT_AT_SECURITY')).toEqual({
      label: 'Left at security',
      tone: 'warning',
    });
    expect(visitorApprovalView('REJECTED').tone).toBe('danger');
  });
});

describe('visitorActions', () => {
  it('offers approve and reject, and nothing else, while approval is pending', () => {
    expect(visitorActions(v({ approvalStatus: 'PENDING' }))).toEqual(['approve', 'reject']);
  });

  it('offers check in to an expected, approved visitor', () => {
    expect(visitorActions(v({ approvalStatus: 'APPROVED' }))).toEqual(['check-in']);
    expect(visitorActions(v({ approvalStatus: null }))).toEqual(['check-in']);
  });

  it('offers check out to someone inside, and nothing once they have left', () => {
    expect(visitorActions(v({ status: 'CHECKED_IN', approvalStatus: 'APPROVED' }))).toEqual([
      'check-out',
    ]);
    expect(visitorActions(v({ status: 'CHECKED_OUT' }))).toEqual([]);
    expect(visitorActions(v({ status: 'DENIED', approvalStatus: 'REJECTED' }))).toEqual([]);
  });
});

describe('filterVisitors', () => {
  const list = [
    v({ id: 'a', name: 'Ravi Kumar', approvalStatus: 'PENDING' }),
    v({
      id: 'b',
      name: 'Meena',
      phone: '9000011111',
      purpose: 'Tuition',
      resident: { name: 'Kamala Iyer' },
    }),
  ];
  const ids = (xs: AdminVisitor[]) => xs.map((x) => x.id);

  it('narrows to those waiting for approval', () => {
    expect(ids(filterVisitors(list, { approval: 'NEEDS_APPROVAL', search: '' }))).toEqual(['a']);
  });

  it.each([
    ['ravi', ['a']],
    ['KAMALA', ['b']],
    ['90000', ['b']],
    ['tuition', ['b']],
    ['  meena ', ['b']],
  ])('searches name, host, phone and purpose (%s)', (search, expected) => {
    expect(ids(filterVisitors(list, { approval: 'ALL', search }))).toEqual(expected);
  });
});

describe('visitorCounts', () => {
  it('counts each status and those waiting for approval', () => {
    const counts = visitorCounts([
      v({ status: 'PENDING', approvalStatus: 'PENDING' }),
      v({ status: 'CHECKED_IN' }),
      v({ status: 'CHECKED_IN' }),
    ]);
    expect(counts).toMatchObject({ ALL: 3, PENDING: 1, CHECKED_IN: 2, CHECKED_OUT: 0 });
    expect(counts.needsApproval).toBe(1);
  });
});

describe('visitorsQuery', () => {
  it('asks the server for the period and status chosen', () => {
    expect(visitorsQuery('TODAY', 'ALL')).toBe('/admin/visitors?date=today');
    expect(visitorsQuery('WEEK', 'CHECKED_IN')).toBe('/admin/visitors?date=week&status=CHECKED_IN');
    expect(visitorsQuery('ALL', 'ALL')).toBe('/admin/visitors');
  });
});

describe('visitTimes', () => {
  const at = (iso: string) => iso;
  it('says when nobody has come in yet, instead of dashes', () => {
    expect(visitTimes(v({}))).toBe('Not in yet');
  });

  it('says when they came in while they are still inside', () => {
    expect(visitTimes(v({ checkedInAt: at('2026-12-06T05:10:00.000Z') }), 'Asia/Kolkata')).toBe(
      'In at 10:40 am',
    );
  });

  it('gives the visit as a span once they have left', () => {
    expect(
      visitTimes(
        v({
          checkedInAt: at('2026-12-06T06:00:00.000Z'),
          checkedOutAt: at('2026-12-06T06:05:00.000Z'),
        }),
        'Asia/Kolkata',
      ),
    ).toBe('11:30 am – 11:35 am');
  });
});
