/**
 * What a resident reads about their own feedback. The app keys its states as
 * RECEIVED / REVIEWED / ACTIONED, so every item read "Received" forever; and
 * a topic the app sent (stored as OTHER with "[Maintenance]" leading the
 * message) read "OTHER" with the tag in the subject.
 *
 * What would make these fail: the backend's own status names sent to the app
 * again; the tag left in the subject. (Admin reads are not aliased.)
 */
import { FeedbackService } from './feedback.service';

function service(rows: unknown[]) {
  const prisma = {
    resident: { findFirst: jest.fn().mockResolvedValue({ id: 'res-1' }) },
    feedback: { findMany: jest.fn().mockResolvedValue(rows) },
  };
  return new FeedbackService(prisma as any);
}

const at = new Date('2026-12-05T10:00:00.000Z');

it('a topic the app sent reads as that topic, and a review reads "Reviewed"', async () => {
  const [fb] = (await service([
    {
      id: 'f1',
      category: 'OTHER',
      status: 'ACKNOWLEDGED',
      message: '[Maintenance] Lift is noisy\n\nIt rattles at night',
      createdAt: at,
    },
  ]).getMyFeedback('user-1')) as any[];
  expect(fb).toMatchObject({
    category: 'Maintenance',
    subject: 'Lift is noisy',
    status: 'REVIEWED',
  });
});

it("a real category keeps its subject as written; resolved reads 'Actioned', new 'Received'", async () => {
  const rows = (await service([
    { id: 'f2', category: 'SUGGESTION', status: 'RESOLVED', message: '[x] y', createdAt: at },
    { id: 'f3', category: 'COMPLAINT', status: 'SUBMITTED', message: 'Gym closed', createdAt: at },
  ]).getMyFeedback('user-1')) as any[];
  expect(rows[0]).toMatchObject({ category: 'SUGGESTION', subject: '[x] y', status: 'ACTIONED' });
  expect(rows[1]).toMatchObject({ status: 'RECEIVED' });
});
