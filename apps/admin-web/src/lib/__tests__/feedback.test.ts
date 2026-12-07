/**
 * src/lib/feedback.ts — how the admin Feedback page reads a submission.
 *
 * What would make these fail: a rating stored as a Decimal (it arrives as
 * the string "4.50") drawn as no stars or as 450; a topic the resident app
 * files under OTHER shown as "Other" with "[Lift]" left in the message; a
 * resolved item still offering "Mark reviewed".
 */
import { describe, expect, it } from 'vitest';

import { feedbackSteps, feedbackStatusView, feedbackTopic, ratingStars } from '@/lib/feedback';

describe('feedbackStatusView', () => {
  it('names and tones every FeedbackStatus', () => {
    expect(['SUBMITTED', 'ACKNOWLEDGED', 'RESOLVED'].map(feedbackStatusView)).toEqual([
      { label: 'Pending', tone: 'info' },
      { label: 'Reviewed', tone: 'progress' },
      { label: 'Resolved', tone: 'success' },
    ]);
  });
});

describe('feedbackTopic', () => {
  it('names a stored category in plain words', () => {
    expect(feedbackTopic('SUGGESTION', 'Add more benches')).toEqual({
      topic: 'Suggestion',
      message: 'Add more benches',
    });
  });

  it('lifts a tagged topic out of an OTHER message', () => {
    expect(feedbackTopic('OTHER', '[Lift] It stops between floors\nSince Monday')).toEqual({
      topic: 'Lift',
      message: 'It stops between floors\nSince Monday',
    });
  });

  it('leaves brackets alone outside OTHER, or when they do not lead', () => {
    expect(feedbackTopic('COMPLAINT', '[Lift] stuck').message).toBe('[Lift] stuck');
    expect(feedbackTopic('OTHER', 'The [Lift] is stuck')).toEqual({
      topic: 'Other',
      message: 'The [Lift] is stuck',
    });
  });
});

describe('ratingStars', () => {
  it('reads a Decimal string or a number as whole stars', () => {
    expect(ratingStars('4.50')).toBe(5);
    expect(ratingStars('4.40')).toBe(4);
    expect(ratingStars(3)).toBe(3);
  });

  it('keeps the count between 1 and 5', () => {
    expect(ratingStars('7')).toBe(5);
    expect(ratingStars('0.6')).toBe(1);
  });

  it('is null when there is no rating', () => {
    expect(ratingStars(null)).toBeNull();
    expect(ratingStars(undefined)).toBeNull();
    expect(ratingStars('0')).toBeNull();
    expect(ratingStars('abc')).toBeNull();
  });
});

describe('feedbackSteps', () => {
  it('offers review and resolve while pending, resolve once reviewed, nothing after', () => {
    expect(feedbackSteps('SUBMITTED')).toEqual({ review: true, resolve: true });
    expect(feedbackSteps('ACKNOWLEDGED')).toEqual({ review: false, resolve: true });
    expect(feedbackSteps('RESOLVED')).toEqual({ review: false, resolve: false });
  });
});
