/** The admin AGM page: meeting status, the meeting and resolution forms, and tallies. */
import type { StatusTone } from '@marzi/ui-core';

import { fromDateTimeLocalValue, toDateTimeLocalValue } from '@/lib/datetime';
import { humanizeEnum } from '@/lib/display';

/** The API's AgmMeetingStatus. The page used to look for "ONGOING", which never comes. */
const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  UPCOMING: { label: 'Coming up', tone: 'info' },
  IN_PROGRESS: { label: 'Under way', tone: 'progress' },
  COMPLETED: { label: 'Held', tone: 'success' },
};

export function agmStatusView(status: string): { label: string; tone: StatusTone } {
  return STATUS[status] ?? { label: humanizeEnum(status) || '—', tone: 'neutral' };
}

/** The one thing to do next with a meeting, or nothing once it has been held. */
export function nextAgmStep(status: string): { status: string; label: string } | null {
  if (status === 'UPCOMING') return { status: 'IN_PROGRESS', label: 'Start the meeting' };
  if (status === 'IN_PROGRESS') return { status: 'COMPLETED', label: 'Mark as held' };
  return null;
}

/** `agenda` is a JSON column: a list of strings when it is anything. */
export function agendaItems(agenda: unknown): string[] {
  if (!Array.isArray(agenda)) return [];
  return agenda
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
}

function webLinkError(value: string): string | undefined {
  const link = value.trim();
  if (!link) return undefined;
  try {
    const url = new URL(link);
    if (url.protocol === 'https:' || url.protocol === 'http:') return undefined;
  } catch {
    // Not a URL at all: fall through to the message.
  }
  return 'Paste a web link starting with https://, or leave it blank.';
}

export type MeetingForm = { title: string; date: string; agenda: string; minutesUrl: string };

export const EMPTY_MEETING: MeetingForm = { title: '', date: '', agenda: '', minutesUrl: '' };

export function meetingErrors(form: MeetingForm): Partial<Record<keyof MeetingForm, string>> {
  const minutesUrl = webLinkError(form.minutesUrl);
  return {
    ...(form.title.trim() ? {} : { title: 'Give the meeting a title.' }),
    ...(fromDateTimeLocalValue(form.date) ? {} : { date: 'Choose a day and time.' }),
    ...(minutesUrl ? { minutesUrl } : {}),
  };
}

/** The picker speaks society wall-clock time; the API takes an instant. */
export function meetingPayload(form: MeetingForm) {
  return {
    title: form.title.trim(),
    date: fromDateTimeLocalValue(form.date) ?? '',
    agenda: agendaItems(form.agenda.split('\n')),
    minutesUrl: form.minutesUrl.trim(),
  };
}

export function meetingFormFrom(m: {
  title: string;
  date: string;
  agenda?: unknown;
  minutesUrl?: string | null;
}): MeetingForm {
  return {
    title: m.title,
    date: toDateTimeLocalValue(m.date),
    agenda: agendaItems(m.agenda).join('\n'),
    minutesUrl: m.minutesUrl ?? '',
  };
}

export type ResolutionForm = { title: string; description: string; votingDeadline: string };

export const EMPTY_RESOLUTION: ResolutionForm = { title: '', description: '', votingDeadline: '' };

export function resolutionErrors(
  form: ResolutionForm,
  now: Date = new Date(),
): Partial<Record<keyof ResolutionForm, string>> {
  const deadline = fromDateTimeLocalValue(form.votingDeadline);
  let votingDeadline: string | undefined;
  if (!deadline) votingDeadline = 'Choose when voting closes.';
  else if (new Date(deadline).getTime() <= now.getTime()) {
    votingDeadline = 'Voting must close after now.';
  }
  return {
    ...(form.title.trim() ? {} : { title: 'Give the resolution a title.' }),
    ...(votingDeadline ? { votingDeadline } : {}),
  };
}

export function resolutionPayload(form: ResolutionForm) {
  const description = form.description.trim();
  return {
    title: form.title.trim(),
    ...(description ? { description } : {}),
    votingDeadline: fromDateTimeLocalValue(form.votingDeadline) ?? '',
  };
}

export function tallyLabel(
  summary: { FOR: number; AGAINST: number; ABSTAIN: number; total: number } | undefined,
): string {
  if (!summary?.total) return 'No votes yet';
  return `${summary.FOR} for · ${summary.AGAINST} against · ${summary.ABSTAIN} abstained`;
}
