/**
 * The maintenance page's arithmetic and wording. Moved here unchanged from
 * the page when it moved to the design system, so the page only renders.
 * Money is never computed here beyond the page's own totals: amounts are the
 * server's, summed for display.
 */
import { formatINR, type StatusTone } from '@marzi/ui-core';

/** Society maintenance rate card (GET/PUT /admin/maintenance/rate-config). */
export type MaintenanceRate = {
  mode: 'FLAT' | 'PER_SQFT';
  flatRate: number;
  ratePerSqft: number;
  dueDay: number;
  overrides: Record<string, number>;
};

/** Result of POST /admin/maintenance/bills/:id/remind. */
export type MaintenanceRemindResult = {
  sent: boolean;
  billId?: string;
  reason?: string;
  channel?: string;
  note?: string;
};

export const BILL_TABS = ['ALL', 'PENDING', 'OVERDUE', 'PAID', 'WAIVED'] as const;
export type BillTab = (typeof BILL_TABS)[number];

type BillLike = { status: string; dueDate: string | Date; amount: number };

/** A pending bill past its due date is overdue; the server stores it as PENDING. */
export function displayStatus(bill: BillLike, now: Date): string {
  return bill.status === 'PENDING' && new Date(bill.dueDate) < now ? 'OVERDUE' : bill.status;
}

export function filterBills<T extends BillLike>(bills: T[], tab: BillTab, now: Date): T[] {
  return bills.filter((b) => {
    if (tab === 'OVERDUE') return displayStatus(b, now) === 'OVERDUE';
    return tab === 'ALL' || b.status === tab;
  });
}

export function billSummary(bills: BillLike[], now: Date) {
  const paid = bills.filter((b) => b.status === 'PAID');
  const totalCount = bills.length;
  return {
    totalAmount: bills.reduce((sum, b) => sum + b.amount, 0),
    paidAmount: paid.reduce((sum, b) => sum + b.amount, 0),
    /** Every bill not paid (waived included), as the page always counted. */
    pendingCount: bills.filter((b) => b.status !== 'PAID').length,
    overdueCount: bills.filter((b) => displayStatus(b, now) === 'OVERDUE').length,
    paidCount: paid.length,
    totalCount,
    ratio: totalCount > 0 ? paid.length / totalCount : 0,
  };
}

const VIEW: Record<string, { label: string; tone: StatusTone }> = {
  PENDING: { label: 'Pending', tone: 'info' },
  PAID: { label: 'Paid', tone: 'success' },
  OVERDUE: { label: 'Overdue', tone: 'danger' },
  PARTIAL: { label: 'Partial', tone: 'warning' },
  WAIVED: { label: 'Waived', tone: 'neutral' },
};

/** A status (or OVERDUE) as words and a tone; anything unknown reads as Pending. */
export function billView(status: string): { label: string; tone: StatusTone } {
  return VIEW[status] ?? VIEW.PENDING;
}

/** What the office can do with a bill in this status. */
export function billActions(status: string): { canUpdate: boolean; canRemind: boolean } {
  return {
    canUpdate: status !== 'PAID' && status !== 'WAIVED',
    canRemind: status !== 'PAID',
  };
}

export function rateLabel(rate: MaintenanceRate | undefined | null): string {
  if (!rate) return 'Set rate';
  return rate.mode === 'FLAT'
    ? `₹${rate.flatRate.toLocaleString('en-IN')} / unit`
    : `₹${rate.ratePerSqft} / sqft`;
}

/** What to tell the office after a reminder: sent, held for quiet hours, or not sent and why. */
export function reminderOutcome(data: MaintenanceRemindResult): { ok: boolean; message: string } {
  if (!data.sent) {
    if (data.note) return { ok: false, message: data.note };
    if (data.reason === 'already_paid') {
      return { ok: false, message: 'This bill is already paid — no reminder was sent.' };
    }
    if (data.reason) return { ok: false, message: `Reminder was not sent (${data.reason}).` };
    return { ok: false, message: 'Reminder could not be sent.' };
  }
  if (data.reason === 'queued_quiet_hours') {
    return {
      ok: true,
      message: data.note ?? 'Reminder queued; it will be delivered after quiet hours.',
    };
  }
  return { ok: true, message: 'Reminder sent.' };
}

// ─── Financial reports ───────────────────────────────────────────────────────

/**
 * A report amount in rupees, tolerating a missing field: `fmt(undefined)`
 * once threw inside toLocaleString and took the whole Reports page down.
 */
export function reportAmount(amount: number | null | undefined): string {
  const n = Number(amount);
  return formatINR(Number.isFinite(n) ? n : 0);
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** "Mar" for "2026-03"; anything else as it came. */
export function reportMonth(isoMonth: string): string {
  const [, mm] = isoMonth.split('-');
  return MONTH_NAMES[parseInt(mm, 10) - 1] ?? isoMonth;
}

/** The aging buckets the report returns, youngest first. */
export const AGING_ROWS: {
  key: 'current' | 'overdue30' | 'overdue60' | 'overdue90';
  label: string;
  tone: StatusTone;
}[] = [
  { key: 'current', label: 'Current (0–30 days)', tone: 'success' },
  { key: 'overdue30', label: 'Overdue 30–60 days', tone: 'warning' },
  { key: 'overdue60', label: 'Overdue 60–90 days', tone: 'warning' },
  { key: 'overdue90', label: 'Overdue 90+ days', tone: 'danger' },
];
