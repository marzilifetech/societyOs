/**
 * src/lib/polls.ts — creating and listing polls in the admin console.
 *
 * What would make these fail: the deadline read in the browser's zone; a
 * poll created with one real option, two the same ("Yes" and "yes" split the
 * vote), or a deadline already past (the API checks none of it); an expired
 * poll listed as live because the server sent no status.
 */
import { describe, expect, it } from 'vitest';

import { EMPTY_POLL, pollErrors, pollIsClosed, pollPayload, sortPolls } from '@/lib/polls';

const NOW = new Date('2026-12-07T06:00:00Z'); // 11:30 IST

describe('pollIsClosed', () => {
  it('trusts the server, and falls back to the deadline', () => {
    expect(pollIsClosed({ deadline: '2027-01-01T00:00:00Z', isClosed: true }, NOW)).toBe(true);
    expect(pollIsClosed({ deadline: '2020-01-01T00:00:00Z', status: 'ACTIVE' }, NOW)).toBe(false);
    expect(pollIsClosed({ deadline: '2026-12-07T05:00:00Z' }, NOW)).toBe(true);
    expect(pollIsClosed({ deadline: '2026-12-08T05:00:00Z' }, NOW)).toBe(false);
  });
});

describe('sortPolls', () => {
  it('puts live polls first, latest deadline first within each', () => {
    const polls = [
      { id: 'old-closed', deadline: '2026-11-01T00:00:00Z' },
      { id: 'live-soon', deadline: '2026-12-08T00:00:00Z' },
      { id: 'live-later', deadline: '2026-12-20T00:00:00Z' },
      { id: 'new-closed', deadline: '2026-12-01T00:00:00Z' },
    ];
    expect(sortPolls(polls, NOW).map((p) => p.id)).toEqual([
      'live-later',
      'live-soon',
      'new-closed',
      'old-closed',
    ]);
  });
});

describe('pollErrors', () => {
  const ok = {
    ...EMPTY_POLL,
    question: 'Paint the lobby?',
    options: ['Yes', 'No'],
    deadline: '2026-12-10T18:00',
  };

  it('accepts a question, two different options and a future deadline', () => {
    expect(pollErrors(ok, NOW)).toEqual({});
  });

  it('needs a question', () => {
    expect(pollErrors({ ...ok, question: '  ' }, NOW).question).toBeDefined();
  });

  it('needs two different options, ignoring blanks and case', () => {
    expect(pollErrors({ ...ok, options: ['Yes', '  '] }, NOW).options).toBeDefined();
    expect(pollErrors({ ...ok, options: ['Yes', 'yes '] }, NOW).options).toBeDefined();
    expect(pollErrors({ ...ok, options: ['Yes', 'No', ''] }, NOW)).toEqual({});
  });

  it('needs a deadline after now, on the society clock', () => {
    expect(pollErrors({ ...ok, deadline: '' }, NOW).deadline).toBeDefined();
    expect(pollErrors({ ...ok, deadline: '2026-12-07T11:00' }, NOW).deadline).toBeDefined();
  });
});

describe('pollPayload', () => {
  it('trims, drops blank options and sends the deadline as society time', () => {
    expect(
      pollPayload({
        question: ' Paint the lobby? ',
        options: [' Yes ', '', 'No'],
        deadline: '2026-12-10T18:00',
        isAnonymous: true,
      }),
    ).toEqual({
      question: 'Paint the lobby?',
      options: ['Yes', 'No'],
      deadline: '2026-12-10T12:30:00.000Z',
      isAnonymous: true,
    });
  });
});
