import type { StatusTone } from '@marzi/ui-core';

/** One piece of feedback, as `GET /feedback/my` returns it (the app's aliases). */
export type FeedbackItem = {
  id: string;
  category: string;
  subject: string;
  status: string;
  submittedAt: string;
  adminReply?: string | null;
  isAnonymous?: boolean;
};

export const FEEDBACK_KEY = ['feedback-mine'] as const;

/** What it is about. Kept as the topic: the server files each under OTHER. */
export const TOPICS = [
  'Maintenance',
  'Security',
  'Cleanliness',
  'Staff',
  'Amenities',
  'General',
].map((t) => ({ value: t, label: t }));

/**
 * Where it stands, in words. The resident routes send RECEIVED, REVIEWED and
 * ACTIONED; the stored names are kept for anything older.
 */
export function feedbackStatus(status: string): { label: string; tone: StatusTone } {
  switch (status) {
    case 'REVIEWED':
    case 'ACKNOWLEDGED':
      return { label: 'Seen by the office', tone: 'progress' };
    case 'ACTIONED':
    case 'RESOLVED':
      return { label: 'Acted on', tone: 'success' };
    default:
      return { label: 'Received', tone: 'info' };
  }
}

/** A topic as written, or a stored category ("SUGGESTION") in plain case. */
export function topicLabel(category: string): string {
  if (!/^[A-Z_]+$/.test(category)) return category;
  const words = category.toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
