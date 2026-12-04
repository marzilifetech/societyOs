/**
 * Anonymous feedback stays anonymous. The admin list included the resident
 * (name and flat) on every row, anonymous or not, so "anonymous" only hid
 * them in screens that remembered to. What would make this fail: an anonymous
 * row reaching the client with its resident attached.
 */
import { FeedbackService } from './feedback.service';

it('drops the resident from anonymous feedback in the admin list', async () => {
  const resident = { id: 'r-1', user: { name: 'Asha Rao' }, flat: { block: 'A', number: '101' } };
  const prisma = {
    feedback: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'f-1', isAnonymous: true, residentId: 'r-1', resident, message: 'a' },
        { id: 'f-2', isAnonymous: false, residentId: 'r-1', resident, message: 'b' },
      ]),
    },
  };
  const rows = await new FeedbackService(prisma as any).getAll('society-1');
  expect(rows[0]).toEqual({ id: 'f-1', isAnonymous: true, resident: null, message: 'a' });
  expect(rows[1].resident).toEqual(resident);
});
