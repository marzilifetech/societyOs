/** The admin Feedback page: statuses, topics, ratings and next steps. */
import type { StatusTone } from '@marzi/ui-core';

import { feedbackState, humanizeEnum } from '@/lib/display';

const TONE: Record<string, StatusTone> = {
  SUBMITTED: 'info',
  ACKNOWLEDGED: 'progress',
  RESOLVED: 'success',
};

export function feedbackStatusView(status: string): { label: string; tone: StatusTone } {
  return { label: feedbackState(status).label, tone: TONE[status] ?? 'neutral' };
}

/**
 * The resident app files a topic it has no category for under OTHER, with
 * "[Topic]" leading the message. The admin API sends the stored values, so
 * the topic is read back out here (the backend does the same for residents).
 */
const TAGGED = /^\[([^\]\n]{1,40})\]\s*/;

export function feedbackTopic(
  category: string,
  message: string,
): { topic: string; message: string } {
  const tag = category === 'OTHER' ? TAGGED.exec(message) : null;
  if (tag) return { topic: tag[1].trim(), message: message.slice(tag[0].length) };
  return { topic: humanizeEnum(category) || 'Other', message };
}

/** Whole stars, 1–5, from a rating stored as a Decimal (sent as a string); null for none. */
export function ratingStars(rating: string | number | null | undefined): number | null {
  if (rating === null || rating === undefined) return null;
  const value = Number(rating);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.min(5, Math.max(1, Math.round(value)));
}

export function feedbackSteps(status: string): { review: boolean; resolve: boolean } {
  return { review: status === 'SUBMITTED', resolve: status !== 'RESOLVED' };
}
