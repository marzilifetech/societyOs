import { plural, type StatusTone } from '@marzi/ui-core';

/** A resolution as `GET /agm/meetings` gives it: counts and your own vote, never the ballot. */
export type Resolution = {
  id: string;
  title: string;
  description: string;
  votingDeadline?: string | null;
  myVote?: string | null;
  forCount?: number;
  againstCount?: number;
  abstainCount?: number;
};

export type Meeting = {
  id: string;
  title: string;
  date: string;
  status: string;
  resolutions: Resolution[];
};

export const MEETINGS_KEY = ['agm-meetings'] as const;

export const CHOICES = [
  { value: 'FOR', label: 'For', icon: 'checkmark-circle-outline' },
  { value: 'AGAINST', label: 'Against', icon: 'close-circle-outline' },
  { value: 'ABSTAIN', label: 'Abstain', icon: 'remove-circle-outline' },
] as const;

export type Choice = (typeof CHOICES)[number]['value'];

export const choiceLabel = (vote: string) => CHOICES.find((c) => c.value === vote)?.label ?? vote;

const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  UPCOMING: { label: 'Upcoming', tone: 'info' },
  ONGOING: { label: 'In progress', tone: 'success' },
  COMPLETED: { label: 'Held', tone: 'neutral' },
};

export const meetingStatus = (status: string) =>
  STATUS[status] ?? { label: 'Upcoming', tone: 'info' as StatusTone };

/** Voting has closed: the meeting is over, or the deadline has passed. */
export function isClosed(r: Resolution, meeting: Pick<Meeting, 'status'>, now = new Date()) {
  if (meeting.status === 'COMPLETED') return true;
  return !!r.votingDeadline && new Date(r.votingDeadline).getTime() <= now.getTime();
}

export const canVote = (r: Resolution, meeting: Pick<Meeting, 'status'>, now = new Date()) =>
  !r.myVote && !isClosed(r, meeting, now);

/** "For 2 · Against 1 · Abstain 0". */
export const tally = (r: Resolution) =>
  `For ${r.forCount ?? 0} · Against ${r.againstCount ?? 0} · Abstain ${r.abstainCount ?? 0}`;

/** "3 resolutions · 1 needs your vote". */
export function meetingSummary(m: Meeting, now = new Date()) {
  const waiting = m.resolutions.filter((r) => canVote(r, m, now)).length;
  return [
    plural(m.resolutions.length, 'resolution'),
    waiting > 0 ? `${waiting} ${waiting === 1 ? 'needs' : 'need'} your vote` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
