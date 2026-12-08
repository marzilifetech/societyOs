/**
 * src/utils/maintenance.ts — the words and sums the resident's maintenance
 * screens show. The amounts are the server's; nothing here computes a charge.
 *
 * What would make these fail: an unknown status shown as "Pending" (or
 * blank); a paid or waived bill counted in what is owed; "Due" showing the
 * latest of several unpaid bills instead of the one due first; a month read
 * as UTC midnight and so shown as the month before west of Greenwich; a
 * "days overdue" that goes negative before the due date; a receipt opened
 * for a failed or older payment instead of the latest successful one.
 */
import {
  billMonth,
  billStatus,
  daysOverdue,
  duesSummary,
  isBillDue,
  newestFirst,
  receiptPayment,
} from '../src/utils/maintenance';

const bill = (id: string, status: string, extra: Record<string, unknown> = {}) => ({
  id,
  month: '2026-11',
  amount: 2500,
  status,
  ...extra,
});

describe('billStatus', () => {
  it('names every status the API sends, with a tone that is not colour alone', () => {
    expect(billStatus('PENDING')).toEqual({ label: 'Pending', tone: 'progress' });
    expect(billStatus('OVERDUE')).toEqual({ label: 'Overdue', tone: 'danger' });
    expect(billStatus('SUCCESS')).toEqual({ label: 'Paid', tone: 'success' });
    expect(billStatus('FAILED')).toEqual({ label: 'Failed', tone: 'danger' });
    expect(billStatus('WAIVED')).toEqual({ label: 'Waived', tone: 'neutral' });
    expect(billStatus('REFUNDED')).toEqual({ label: 'Refunded', tone: 'neutral' });
  });

  it('shows an unknown status as it came, never as Pending', () => {
    expect(billStatus('PARTIAL')).toEqual({ label: 'PARTIAL', tone: 'neutral' });
    expect(billStatus(undefined)).toEqual({ label: '', tone: 'neutral' });
  });
});

describe('isBillDue', () => {
  it('only pending and overdue bills are owed', () => {
    expect(['PENDING', 'OVERDUE', 'SUCCESS', 'WAIVED', 'FAILED'].map(isBillDue)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });
});

describe('duesSummary', () => {
  it('adds up what is owed and nothing else', () => {
    const s = duesSummary([
      bill('a', 'PENDING', { amount: 2500, dueDate: '2026-12-10T00:00:00.000Z' }),
      bill('b', 'OVERDUE', { amount: 1200.5, dueDate: '2026-11-10T00:00:00.000Z' }),
      bill('c', 'SUCCESS', { amount: 9999 }),
      bill('d', 'WAIVED', { amount: 500 }),
    ]);
    expect(s.totalDue).toBe(3700.5);
    expect(s.due.map((b) => b.id)).toEqual(['a', 'b']);
    expect(s.hasOverdue).toBe(true);
  });

  it('"due" is the date of the bill due first, not the last one raised', () => {
    // The API sends bills newest due date first.
    const s = duesSummary([
      bill('a', 'PENDING', { dueDate: '2026-12-10T00:00:00.000Z' }),
      bill('b', 'OVERDUE', { dueDate: '2026-11-10T00:00:00.000Z' }),
    ]);
    expect(s.firstDueDate).toBe('2026-11-10T00:00:00.000Z');
  });

  it('keeps the three most recent paid bills, in the order the API sent them', () => {
    const s = duesSummary(['p1', 'p2', 'p3', 'p4'].map((id) => bill(id, 'SUCCESS')));
    expect(s.recentPaid.map((b) => b.id)).toEqual(['p1', 'p2', 'p3']);
    expect(s.totalDue).toBe(0);
    expect(s.hasOverdue).toBe(false);
    expect(s.firstDueDate).toBeUndefined();
  });

  it('copes with no bills at all', () => {
    expect(duesSummary(undefined)).toEqual({
      due: [],
      totalDue: 0,
      hasOverdue: false,
      firstDueDate: undefined,
      recentPaid: [],
    });
  });
});

describe('billMonth', () => {
  it('reads the billing period as words, in any time zone', () => {
    expect(billMonth('2026-03')).toBe('March 2026');
    expect(billMonth('2026-12')).toBe('December 2026');
    expect(billMonth('2027-01')).toBe('January 2027');
  });

  it('shows anything it cannot read as it came', () => {
    expect(billMonth('Q3 2026')).toBe('Q3 2026');
    expect(billMonth('2026-13')).toBe('2026-13');
  });
});

describe('daysOverdue', () => {
  const now = new Date('2026-12-07T10:00:00.000Z');
  it('counts whole days past the due date', () => {
    expect(daysOverdue('2026-12-01T00:00:00.000Z', now)).toBe(6);
  });
  it('is never negative, and nothing for no date', () => {
    expect(daysOverdue('2026-12-20T00:00:00.000Z', now)).toBe(0);
    expect(daysOverdue(undefined, now)).toBe(0);
    expect(daysOverdue('not a date', now)).toBe(0);
  });
});

describe('newestFirst', () => {
  it('orders by billing period, newest first, without touching the input', () => {
    const input = [
      bill('a', 'PENDING', { month: '2026-09' }),
      bill('b', 'PENDING', { month: '2026-11' }),
    ];
    expect(newestFirst(input).map((b) => b.id)).toEqual(['b', 'a']);
    expect(input.map((b) => b.id)).toEqual(['a', 'b']);
  });
});

describe('receiptPayment', () => {
  const pay = (id: string, status: string, paidAt?: string | null) => ({
    id,
    amount: 1250,
    status,
    paidAt,
  });

  it('is the latest successful payment, whatever order they arrive in', () => {
    expect(
      receiptPayment([
        pay('failed-latest', 'FAILED', '2026-11-20T05:00:00.000Z'),
        pay('first-half', 'SUCCESS', '2026-11-05T05:00:00.000Z'),
        pay('second-half', 'SUCCESS', '2026-11-12T05:00:00.000Z'),
        pay('refunded', 'REFUNDED', '2026-11-25T05:00:00.000Z'),
      ])?.id,
    ).toBe('second-half');
  });

  it('puts a successful payment with no date after the dated ones', () => {
    expect(
      receiptPayment([pay('undated', 'SUCCESS', null), pay('dated', 'SUCCESS', '2026-11-05')])?.id,
    ).toBe('dated');
    expect(receiptPayment([pay('undated', 'SUCCESS')])?.id).toBe('undated');
  });

  it('is nothing when no payment went through', () => {
    expect(receiptPayment([pay('p', 'PENDING'), pay('f', 'FAILED')])).toBeUndefined();
    expect(receiptPayment([])).toBeUndefined();
    expect(receiptPayment(undefined)).toBeUndefined();
  });
});
