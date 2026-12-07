/**
 * Feedback timings and words, shared by ui-native and ui-web so a resident
 * meets the same message, for the same time, in the app and in /care.
 *
 * Each screen may pass its own (translated) title and body; these are the
 * plain-language defaults.
 */

import type { ToastOptions } from './contract';

/** Long enough for a slow reader. WCAG 2.2.1 asks for enough time to read. */
export const MIN_TOAST_MS = 4000;
/** A longer message stays longer: about a slow reading pace per character. */
export const TOAST_MS_PER_CHAR = 60;

/** How long a toast stays: at least 4 s, longer for longer text or when asked. */
export function toastDurationMs({
  message,
  durationMs,
}: Pick<ToastOptions, 'message' | 'durationMs'>): number {
  return Math.max(MIN_TOAST_MS, durationMs ?? 0, message.length * TOAST_MS_PER_CHAR);
}

export const STATE_COPY = {
  loading: 'Loading',
  retry: 'Try again',
  dismiss: 'Dismiss',
  /** A refresh failed; the last good data is still on screen. */
  stale: 'Couldn’t refresh — showing what we had',
  error: {
    title: 'Couldn’t load this',
    body: 'Something went wrong on our side. Please try again.',
  },
  offline: {
    title: 'You’re offline',
    body: 'Check your internet connection. We’ll show the latest as soon as you’re back.',
  },
} as const;

/**
 * "Not sent. <why>." — what failed, then the reason as a sentence, or what to
 * do when there is none. Server messages often lack a full stop, and one
 * glued to "Please try again" read as a single run-on line.
 */
export function failedMessage(what: string, err: unknown): string {
  const why = err instanceof Error ? err.message.trim() : '';
  if (!why) return `${what}. Please try again.`;
  return `${what}. ${/[.!?]$/.test(why) ? why : `${why}.`}`;
}
