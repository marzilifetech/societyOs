import type { NoticeAuthorFields } from '@societyos/mobile-core';

import { istDayNumber } from './marzi-events';

/** A notice as GET /notices returns it: pinned first, newest first. */
export type Notice = NoticeAuthorFields & {
  id: string;
  title: string;
  body?: string;
  publishedAt?: string;
  createdAt?: string;
  isPinned?: boolean;
  category?: string;
};

export type PollOption = { id: string; label: string; votes: number };

/** An open poll as GET /notices/polls returns it, with the counts so far. */
export type Poll = {
  id: string;
  question: string;
  closesAt?: string;
  totalVotes: number;
  options: PollOption[];
  votedOptionId: string | null;
};

/** A neighbour's birthday, from GET /residents/birthdays. */
export type Birthday = {
  id: string;
  name: string;
  flat: string;
  date: string;
};

/** "Closes today", "Closes tomorrow", "Closes in 3 days" — counted in India days. */
export function closesIn(iso: string | undefined, now: Date = new Date()): string {
  if (!iso) return '';
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const days = istDayNumber(at) - istDayNumber(now);
  if (days <= 0) return 'Closes today';
  if (days === 1) return 'Closes tomorrow';
  return `Closes in ${days} days`;
}

/** Each option's votes and its whole-percent share; 0% all round before the first vote. */
export function pollResults(
  poll: Pick<Poll, 'totalVotes' | 'options'>,
): (PollOption & { percent: number })[] {
  return poll.options.map((o) => ({
    ...o,
    percent: poll.totalVotes > 0 ? Math.round((o.votes / poll.totalVotes) * 100) : 0,
  }));
}

/** "Asha Rao" → "AR". */
export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

/** An icon for a notice's category; a megaphone when there is none. */
export function noticeIcon(category?: string): string {
  const c = (category ?? '').toLowerCase();
  if (c.includes('water') || c.includes('maintenance')) return 'water-outline';
  if (c.includes('meeting') || c.includes('general')) return 'people-outline';
  if (c.includes('security') || c.includes('gate')) return 'shield-outline';
  if (c.includes('event') || c.includes('celebrat')) return 'sparkles-outline';
  return 'megaphone-outline';
}

/** Birthdays falling on the phone's today. */
export function todayBirthdays<T extends { date: string }>(
  list: T[],
  today: Date = new Date(),
): T[] {
  return list.filter((b) => {
    const d = new Date(b.date);
    return d.getDate() === today.getDate() && d.getMonth() === today.getMonth();
  });
}
