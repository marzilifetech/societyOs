/**
 * src/lib/maintenance.ts — the maintenance page's arithmetic and wording,
 * moved out of the page unchanged when it moved to the design system.
 *
 * What would make these fail: a pending bill past its due date not counted or
 * shown as overdue (or a paid one that is); the Overdue tab showing anything
 * but those; Pending units counting paid bills; the collection rate dividing
 * by zero on an empty month; a waived bill offered "Update status"; a paid
 * bill offered a reminder; a reminder the server did not send reported as
 * sent; the rate card read as ₹0.
 */
import { describe, expect, it } from 'vitest';

import {
  AGING_ROWS,
  billActions,
  billSummary,
  billView,
  displayStatus,
  filterBills,
  rateLabel,
  reminderOutcome,
  reportAmount,
  reportMonth,
} from '@/lib/maintenance';

const NOW = new Date('2026-12-07T10:00:00.000Z');
const bill = (status: string, dueDate: string, amount = 1000) => ({ status, dueDate, amount });

const BILLS = [
  bill('PENDING', '2026-12-01T00:00:00.000Z', 1000), // overdue
  bill('PENDING', '2026-12-20T00:00:00.000Z', 2000), // not yet due
  bill('PAID', '2026-12-01T00:00:00.000Z', 1500),
  bill('WAIVED', '2026-12-01T00:00:00.000Z', 500),
];

describe('displayStatus', () => {
  it('a pending bill past its due date is overdue', () => {
    expect(displayStatus(BILLS[0], NOW)).toBe('OVERDUE');
  });
  it('anything else keeps its own status', () => {
    expect(displayStatus(BILLS[1], NOW)).toBe('PENDING');
    expect(displayStatus(BILLS[2], NOW)).toBe('PAID');
    expect(displayStatus(BILLS[3], NOW)).toBe('WAIVED');
  });
});

describe('filterBills', () => {
  it('All shows every bill', () => {
    expect(filterBills(BILLS, 'ALL', NOW)).toHaveLength(4);
  });
  it('Overdue shows only pending bills past their due date', () => {
    expect(filterBills(BILLS, 'OVERDUE', NOW)).toEqual([BILLS[0]]);
  });
  it('Pending shows bills whose stored status is pending, overdue included', () => {
    expect(filterBills(BILLS, 'PENDING', NOW)).toEqual([BILLS[0], BILLS[1]]);
  });
  it('Paid and Waived match their status', () => {
    expect(filterBills(BILLS, 'PAID', NOW)).toEqual([BILLS[2]]);
    expect(filterBills(BILLS, 'WAIVED', NOW)).toEqual([BILLS[3]]);
  });
});

describe('billSummary', () => {
  it('totals what was billed and collected, and counts what is outstanding', () => {
    expect(billSummary(BILLS, NOW)).toEqual({
      totalAmount: 5000,
      paidAmount: 1500,
      pendingCount: 3,
      overdueCount: 1,
      paidCount: 1,
      totalCount: 4,
      ratio: 0.25,
    });
  });
  it('an empty month is all zeros, not NaN', () => {
    expect(billSummary([], NOW)).toEqual({
      totalAmount: 0,
      paidAmount: 0,
      pendingCount: 0,
      overdueCount: 0,
      paidCount: 0,
      totalCount: 0,
      ratio: 0,
    });
  });
});

describe('billView', () => {
  it('names each status and gives it a tone', () => {
    expect(billView('OVERDUE')).toEqual({ label: 'Overdue', tone: 'danger' });
    expect(billView('PAID')).toEqual({ label: 'Paid', tone: 'success' });
    expect(billView('PARTIAL')).toEqual({ label: 'Partial', tone: 'warning' });
    expect(billView('WAIVED')).toEqual({ label: 'Waived', tone: 'neutral' });
    expect(billView('PENDING')).toEqual({ label: 'Pending', tone: 'info' });
  });
  it('an unknown status reads as pending, as before', () => {
    expect(billView('SOMETHING_NEW')).toEqual({ label: 'Pending', tone: 'info' });
  });
});

describe('billActions', () => {
  it('an unpaid bill can be updated and reminded', () => {
    expect(billActions('PENDING')).toEqual({ canUpdate: true, canRemind: true });
  });
  it('a paid bill offers neither', () => {
    expect(billActions('PAID')).toEqual({ canUpdate: false, canRemind: false });
  });
  it('a waived bill cannot be updated, but can still be reminded, as before', () => {
    expect(billActions('WAIVED')).toEqual({ canUpdate: false, canRemind: true });
  });
});

describe('rateLabel', () => {
  it('says what a unit or a square foot is charged', () => {
    expect(
      rateLabel({ mode: 'FLAT', flatRate: 2500, ratePerSqft: 0, dueDay: 10, overrides: {} }),
    ).toBe('₹2,500 / unit');
    expect(
      rateLabel({ mode: 'PER_SQFT', flatRate: 0, ratePerSqft: 3.5, dueDay: 10, overrides: {} }),
    ).toBe('₹3.5 / sqft');
  });
  it('no rate card yet says so', () => {
    expect(rateLabel(undefined)).toBe('Set rate');
  });
});

describe('reminderOutcome', () => {
  it('sent', () => {
    expect(reminderOutcome({ sent: true })).toEqual({ ok: true, message: 'Reminder sent.' });
  });
  it('held for quiet hours is still a success, with the server’s note', () => {
    expect(
      reminderOutcome({ sent: true, reason: 'queued_quiet_hours', note: 'After 7 am.' }),
    ).toEqual({ ok: true, message: 'After 7 am.' });
    expect(reminderOutcome({ sent: true, reason: 'queued_quiet_hours' })).toEqual({
      ok: true,
      message: 'Reminder queued; it will be delivered after quiet hours.',
    });
  });
  it('not sent is a failure, never "sent"', () => {
    expect(reminderOutcome({ sent: false, reason: 'already_paid' })).toEqual({
      ok: false,
      message: 'This bill is already paid — no reminder was sent.',
    });
    expect(reminderOutcome({ sent: false, reason: 'no_device' })).toEqual({
      ok: false,
      message: 'Reminder was not sent (no_device).',
    });
    expect(reminderOutcome({ sent: false })).toEqual({
      ok: false,
      message: 'Reminder could not be sent.',
    });
    expect(reminderOutcome({ sent: false, note: 'Server says no.' })).toEqual({
      ok: false,
      message: 'Server says no.',
    });
  });
});

describe('reportAmount', () => {
  // One missing field (`outstanding` on a payload that only carried
  // `totalOutstanding`) threw inside toLocaleString and blanked the Reports
  // page. A missing or unreadable amount reads ₹0 instead.
  it('formats an amount in rupees', () => {
    expect(reportAmount(125000)).toBe('₹1,25,000');
  });
  it('a missing or unreadable amount is ₹0, never a crash', () => {
    expect(reportAmount(undefined)).toBe('₹0');
    expect(reportAmount(null)).toBe('₹0');
    expect(reportAmount(Number.NaN)).toBe('₹0');
  });
  it('more collected than billed shows a minus', () => {
    expect(reportAmount(-500)).toBe('−₹500');
  });
});

describe('reportMonth', () => {
  it('names the month of a YYYY-MM key', () => {
    expect(reportMonth('2026-03')).toBe('Mar');
    expect(reportMonth('2026-12')).toBe('Dec');
  });
  it('anything else is shown as it came', () => {
    expect(reportMonth('2026-13')).toBe('2026-13');
    expect(reportMonth('bad')).toBe('bad');
  });
});

describe('AGING_ROWS', () => {
  it('lists the four buckets oldest last, each with a tone', () => {
    expect(AGING_ROWS.map((r) => [r.key, r.tone])).toEqual([
      ['current', 'success'],
      ['overdue30', 'warning'],
      ['overdue60', 'warning'],
      ['overdue90', 'danger'],
    ]);
  });
});
