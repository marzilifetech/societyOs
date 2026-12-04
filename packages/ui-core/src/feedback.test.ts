/**
 * The words and timings both renderers use for feedback, decided once.
 *
 * A toast that vanishes before a slow reader has finished it is a message
 * they never got; a state message in developer words ("Network request
 * failed", "500") is one they cannot act on.
 */

import { MIN_TOAST_MS, STATE_COPY, toastDurationMs } from './feedback';

describe('toastDurationMs', () => {
  it('keeps a short message up for at least 4 s', () => {
    expect(toastDurationMs({ message: 'Saved' })).toBe(MIN_TOAST_MS);
    expect(MIN_TOAST_MS).toBeGreaterThanOrEqual(4000);
  });

  it('keeps a longer message up longer, in proportion to its length', () => {
    const long = 'Your request has been sent to the society office. They will call you today.';
    expect(toastDurationMs({ message: long })).toBeGreaterThan(MIN_TOAST_MS);
    expect(toastDurationMs({ message: `${long} ${long}` })).toBeGreaterThan(
      toastDurationMs({ message: long }),
    );
  });

  it('honours a longer requested duration, never a shorter one', () => {
    expect(toastDurationMs({ message: 'Saved', durationMs: 10_000 })).toBe(10_000);
    expect(toastDurationMs({ message: 'Saved', durationMs: 1000 })).toBe(MIN_TOAST_MS);
  });
});

describe('STATE_COPY', () => {
  const lines = [
    STATE_COPY.loading,
    STATE_COPY.retry,
    STATE_COPY.dismiss,
    STATE_COPY.stale,
    STATE_COPY.error.title,
    STATE_COPY.error.body,
    STATE_COPY.offline.title,
    STATE_COPY.offline.body,
  ];

  it('speaks plainly — no developer words or codes', () => {
    for (const line of lines) {
      expect(line).not.toMatch(/error|exception|fetch|request|server|null|undefined|\b\d{3}\b/i);
    }
  });

  it('tells the reader what to do next when something went wrong', () => {
    expect(STATE_COPY.error.body).toMatch(/try again/i);
    expect(STATE_COPY.offline.body).toMatch(/check your internet/i);
  });
});
