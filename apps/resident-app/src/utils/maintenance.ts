/**
 * The resident's maintenance screens: a bill's status in words, what is owed,
 * and the dates. The amounts are the server's; nothing here computes a
 * charge. Bills are paid at the society office — the app has no gateway.
 */
import type { StatusTone } from '@marzi/ui-core';

/** A bill as GET /maintenance/bills sends it (`total` as a number, `period` as `month`). */
export type ResidentBill = {
  id: string;
  /** "2026-03" */
  month: string;
  amount: number;
  /** PaymentStatus, or OVERDUE for a pending bill past its due date. */
  status: string;
  dueDate?: string;
  description?: string;
};

const BILL_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  PENDING: { label: 'Pending', tone: 'progress' },
  OVERDUE: { label: 'Overdue', tone: 'danger' },
  SUCCESS: { label: 'Paid', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'danger' },
  WAIVED: { label: 'Waived', tone: 'neutral' },
  REFUNDED: { label: 'Refunded', tone: 'neutral' },
};

/** A status in words and a tone. An unknown one shows as it came, never as "Pending". */
export function billStatus(status: string | null | undefined): { label: string; tone: StatusTone } {
  return BILL_STATUS[String(status)] ?? { label: String(status ?? ''), tone: 'neutral' };
}

/** Owed: pending, or pending past its due date. */
export function isBillDue(status: string): boolean {
  return status === 'PENDING' || status === 'OVERDUE';
}

export function duesSummary<T extends ResidentBill>(bills: T[] | undefined) {
  const list = bills ?? [];
  const due = list.filter((b) => isBillDue(b.status));
  const dueDates = due
    .map((b) => b.dueDate)
    .filter((d): d is string => !!d && !Number.isNaN(new Date(d).getTime()))
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
  return {
    due,
    totalDue: due.reduce((sum, b) => sum + b.amount, 0),
    hasOverdue: due.some((b) => b.status === 'OVERDUE'),
    /** The bill due first: the API lists the latest due date first. */
    firstDueDate: dueDates[0],
    recentPaid: list.filter((b) => b.status === 'SUCCESS').slice(0, 3),
  };
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * "March 2026" for "2026-03". Read from the text, not through `new Date`,
 * which takes "2026-03-01" as UTC midnight: west of Greenwich that is still
 * February.
 */
export function billMonth(month: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(month ?? '');
  const i = m ? Number(m[2]) - 1 : -1;
  return m && i >= 0 && i < 12 ? `${MONTHS[i]} ${m[1]}` : String(month ?? '');
}

/** "10 March" — or "10 March 2026" with the year. */
export function billDate(iso: string, withYear = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    ...(withYear ? { year: 'numeric' as const } : null),
  });
}

/** Whole days since the due date; 0 before it, or with no date. */
export function daysOverdue(dueDate: string | undefined, now: Date = new Date()): number {
  if (!dueDate) return 0;
  const due = new Date(dueDate).getTime();
  if (Number.isNaN(due)) return 0;
  return Math.max(0, Math.floor((now.getTime() - due) / 86_400_000));
}

/** By billing period, newest first. */
export function newestFirst<T extends { month: string }>(bills: T[]): T[] {
  return [...bills].sort((a, b) => b.month.localeCompare(a.month));
}

type BillPayment = { id: string; status?: string; paidAt?: string | null };

/**
 * The payment a paid bill's receipt is for: the latest one that went
 * through. The server lists a bill's payments in no fixed order, and a
 * failed or refunded attempt has no receipt worth opening. A successful
 * payment with no date sorts after the dated ones.
 */
export function receiptPayment<T extends BillPayment>(payments: T[] | undefined): T | undefined {
  const when = (p: T) => {
    const t = p.paidAt ? new Date(p.paidAt).getTime() : Number.NaN;
    return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t;
  };
  return (payments ?? [])
    .filter((p) => p.status === 'SUCCESS')
    .sort((a, b) => when(b) - when(a))[0];
}
