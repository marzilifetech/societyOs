/**
 * src/lib/agm.ts — the admin AGM page.
 *
 * What would make these fail: the status chip keyed on "ONGOING", which the
 * API never sends (it sends IN_PROGRESS), so a meeting under way looked like
 * a finished one; a meeting time read in the browser's zone instead of the
 * society's; a voting deadline already past accepted, so nobody could vote;
 * an agenda with blank lines sent as blank items; a minutes "link" that is
 * not a web address saved for residents to tap.
 */
import { describe, expect, it } from 'vitest';

import {
  agendaItems,
  agmStatusView,
  EMPTY_MEETING,
  EMPTY_RESOLUTION,
  meetingErrors,
  meetingFormFrom,
  meetingPayload,
  nextAgmStep,
  resolutionErrors,
  resolutionPayload,
  tallyLabel,
} from '@/lib/agm';

const NOW = new Date('2026-12-07T06:30:00.000Z'); // 12:00 IST

describe('agmStatusView', () => {
  it('names each status the API sends, with a tone', () => {
    expect(agmStatusView('UPCOMING')).toEqual({ label: 'Coming up', tone: 'info' });
    expect(agmStatusView('IN_PROGRESS')).toEqual({ label: 'Under way', tone: 'progress' });
    expect(agmStatusView('COMPLETED')).toEqual({ label: 'Held', tone: 'success' });
    expect(agmStatusView('SOMETHING_NEW')).toEqual({ label: 'Something new', tone: 'neutral' });
  });
});

describe('nextAgmStep', () => {
  it('moves a meeting forward one step, and stops when it has been held', () => {
    expect(nextAgmStep('UPCOMING')).toEqual({ status: 'IN_PROGRESS', label: 'Start the meeting' });
    expect(nextAgmStep('IN_PROGRESS')).toEqual({ status: 'COMPLETED', label: 'Mark as held' });
    expect(nextAgmStep('COMPLETED')).toBeNull();
  });
});

describe('agendaItems', () => {
  it('reads the stored agenda, whatever shape it came in', () => {
    expect(agendaItems(['Accounts', ' ', 'Elections'])).toEqual(['Accounts', 'Elections']);
    expect(agendaItems(null)).toEqual([]);
    expect(agendaItems('not a list')).toEqual([]);
  });
});

describe('meeting form', () => {
  it('needs a title and a day and time; minutes must be a web link', () => {
    expect(meetingErrors(EMPTY_MEETING)).toEqual({
      title: 'Give the meeting a title.',
      date: 'Choose a day and time.',
    });
    expect(
      meetingErrors({
        title: 'AGM 2026',
        date: '2026-12-20T10:00',
        agenda: '',
        minutesUrl: 'minutes.pdf',
      }),
    ).toEqual({ minutesUrl: 'Paste a web link starting with https://, or leave it blank.' });
  });

  it('sends society time as an instant, and the agenda one item per line', () => {
    expect(
      meetingPayload({
        title: ' AGM 2026 ',
        date: '2026-12-20T10:00',
        agenda: 'Adoption of accounts\n\n  Election of office bearers \n',
        minutesUrl: '',
      }),
    ).toEqual({
      title: 'AGM 2026',
      date: '2026-12-20T04:30:00.000Z',
      agenda: ['Adoption of accounts', 'Election of office bearers'],
      minutesUrl: '',
    });
  });

  it('fills the form from a meeting, in society time', () => {
    expect(
      meetingFormFrom({
        title: 'AGM 2026',
        date: '2026-12-20T04:30:00.000Z',
        agenda: ['Accounts', 'Elections'],
        minutesUrl: null,
      }),
    ).toEqual({
      title: 'AGM 2026',
      date: '2026-12-20T10:00',
      agenda: 'Accounts\nElections',
      minutesUrl: '',
    });
  });
});

describe('resolution form', () => {
  it('needs a title and a voting deadline that has not passed', () => {
    expect(resolutionErrors(EMPTY_RESOLUTION, NOW)).toEqual({
      title: 'Give the resolution a title.',
      votingDeadline: 'Choose when voting closes.',
    });
    expect(
      resolutionErrors(
        { title: 'Repaint', description: '', votingDeadline: '2026-12-07T11:00' },
        NOW,
      ),
    ).toEqual({ votingDeadline: 'Voting must close after now.' });
    expect(
      resolutionErrors(
        { title: 'Repaint', description: '', votingDeadline: '2026-12-07T13:00' },
        NOW,
      ),
    ).toEqual({});
  });

  it('sends the deadline as an instant, and a blank description as nothing', () => {
    expect(
      resolutionPayload({
        title: ' Repaint ',
        description: ' ',
        votingDeadline: '2026-12-07T13:00',
      }),
    ).toEqual({ title: 'Repaint', votingDeadline: '2026-12-07T07:30:00.000Z' });
  });
});

describe('tallyLabel', () => {
  it('says the votes in words', () => {
    expect(tallyLabel({ FOR: 12, AGAINST: 3, ABSTAIN: 1, total: 16 })).toBe(
      '12 for · 3 against · 1 abstained',
    );
    expect(tallyLabel({ FOR: 0, AGAINST: 0, ABSTAIN: 0, total: 0 })).toBe('No votes yet');
    expect(tallyLabel(undefined)).toBe('No votes yet');
  });
});
