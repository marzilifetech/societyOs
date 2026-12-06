import { formatINR, plural } from '@marzi/ui-core';
import type { StatusTone } from '@marzi/ui-core';

import { SOCIETY_TIME_ZONE } from '@/lib/datetime';

/**
 * The dashboard's rules, out of its JSX: what is urgent and in what order,
 * which events are coming up, and when a dismissed SOS banner comes back.
 */

/** "Sunday, 6 December 2026", in society time whatever the browser's zone. */
export function dashboardDate(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: SOCIETY_TIME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('weekday')}, ${get('day')} ${get('month')} ${get('year')}`;
}

export type InboxKind = 'sos' | 'bills' | 'resident' | 'complaints' | 'birthdays';
export type InboxRow = {
  id: string;
  kind: InboxKind;
  label: string;
  href: string;
  tone: StatusTone;
};

type PendingResident = { id: string; name?: string | null; phone?: string | null };

/** Rows past this belong on the page they link to. */
const INBOX_LIMIT = 5;
const INBOX_RESIDENTS = 3;

/**
 * What needs the admin now, most serious first: an open SOS, overdue bills,
 * residents waiting to be let in, complaints, then birthdays. At most five.
 */
export function inboxRows(input: {
  activeSos: number;
  overdueBills: number;
  pendingResidents: PendingResident[];
  openComplaints: number;
  birthdaysToday: number;
}): InboxRow[] {
  const rows: InboxRow[] = [];
  if (input.activeSos > 0) {
    rows.push({
      id: 'sos',
      kind: 'sos',
      label: plural(input.activeSos, 'open SOS alert'),
      href: '/sos',
      tone: 'danger',
    });
  }
  if (input.overdueBills > 0) {
    rows.push({
      id: 'bills',
      kind: 'bills',
      label: plural(input.overdueBills, 'overdue maintenance bill'),
      href: '/maintenance',
      tone: 'warning',
    });
  }
  for (const r of input.pendingResidents.slice(0, INBOX_RESIDENTS)) {
    const who = r.name?.trim() || r.phone?.trim() || 'a new resident';
    rows.push({
      id: `resident-${r.id}`,
      kind: 'resident',
      label: `Approve ${who}`,
      href: `/residents/${r.id}`,
      tone: 'progress',
    });
  }
  if (input.openComplaints > 0) {
    rows.push({
      id: 'complaints',
      kind: 'complaints',
      label: plural(input.openComplaints, 'pending complaint'),
      href: '/complaints',
      tone: 'warning',
    });
  }
  if (input.birthdaysToday > 0) {
    rows.push({
      id: 'birthdays',
      kind: 'birthdays',
      label: `${plural(input.birthdaysToday, 'birthday')} today`,
      href: '#today-at-society',
      tone: 'info',
    });
  }
  return rows.slice(0, INBOX_LIMIT);
}

export type DashboardEvent = {
  id: string;
  title: string;
  startAt: string;
  venue: string;
  registeredCount: number;
  maxAttendees: number;
  status?: string;
  /** Server-derived: PUBLISHED and still in the future. Cancelled is never upcoming. */
  isUpcoming?: boolean;
};

/**
 * Published events still to come, soonest first, at most `limit`.
 * `isUpcoming` comes from the server (AdminService.getAdminEvents) so every
 * surface agrees; the status check covers a cached response from an older API.
 */
export function upcomingEvents(events: DashboardEvent[], now: Date, limit = 3): DashboardEvent[] {
  return events
    .filter(
      (e) =>
        e.isUpcoming ??
        (e.status !== 'CANCELLED' && e.status !== 'DRAFT' && new Date(e.startAt) > now),
    )
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
    .slice(0, limit);
}

const WEEK_MS = 7 * 86_400_000;

/** The event, if it starts within the next seven days. */
export function nextEventThisWeek(
  event: DashboardEvent | undefined,
  now: Date,
): DashboardEvent | undefined {
  if (!event) return undefined;
  return new Date(event.startAt).getTime() - now.getTime() < WEEK_MS ? event : undefined;
}

/** "12 of 40 places taken", or "12 registered" when there is no capacity. */
export function registrationLabel(e: Pick<DashboardEvent, 'registeredCount' | 'maxAttendees'>) {
  return e.maxAttendees
    ? `${e.registeredCount} of ${e.maxAttendees} places taken`
    : `${e.registeredCount} registered`;
}

const BIRTHDAY_NAMES = 3;

/** "5 birthdays today" and "A, B, C and 2 more". */
export function birthdayLine(people: { id: string; name: string }[]): {
  title: string;
  names: string;
} {
  if (people.length === 0) return { title: 'No birthdays today', names: '' };
  const shown = people.slice(0, BIRTHDAY_NAMES).map((p) => p.name);
  const rest = people.length - shown.length;
  return {
    title: `${plural(people.length, 'birthday')} today`,
    names: rest > 0 ? `${shown.join(', ')} and ${rest} more` : shown.join(', '),
  };
}

/** How long a dismissed SOS banner stays away. Ten minutes, then it returns. */
export const SOS_SNOOZE_MS = 10 * 60_000;

/**
 * Whether a dismissal stored at `stored` (epoch ms, as a string) still hides
 * the SOS banner. A garbled or future stamp never hides it: an SOS banner
 * stuck off is worse than one shown twice.
 */
export function isSnoozed(stored: string | null, now: Date): boolean {
  if (!stored) return false;
  const at = Number(stored);
  if (!Number.isFinite(at)) return false;
  const age = now.getTime() - at;
  return age >= 0 && age < SOS_SNOOZE_MS;
}

export type AttendanceTile = { label: string; value: number | string; tone: StatusTone };

/** Today's staff counts. Absence is danger only when someone is absent. */
export function attendanceTiles(s: {
  onDuty: number;
  checkedOut: number;
  onLeave: number;
  absent: number;
}): AttendanceTile[] {
  return [
    { label: 'On duty', value: s.onDuty, tone: 'success' },
    { label: 'Checked out', value: s.checkedOut, tone: 'neutral' },
    { label: 'On leave', value: s.onLeave, tone: 'info' },
    { label: 'Absent', value: s.absent, tone: s.absent > 0 ? 'danger' : 'neutral' },
  ];
}

export type MoneySnapshot = {
  collected: number;
  outstanding: number;
  overdue: number;
  period: string;
};

/**
 * The period's maintenance money in rupees with Indian grouping
 * (₹8,45,000). Display only: the figures are the API's, untouched. Overdue
 * is danger only when something is overdue.
 */
export function moneyTiles(m: MoneySnapshot): AttendanceTile[] {
  const tile = (label: string, amount: number, tone: StatusTone) => ({
    label,
    value: formatINR(amount),
    tone,
  });
  return [
    tile('Collected', m.collected, 'success'),
    tile('Outstanding', m.outstanding, 'warning'),
    tile('Overdue', m.overdue, m.overdue > 0 ? 'danger' : 'neutral'),
  ];
}
