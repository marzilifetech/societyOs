/**
 * Anonymous feedback stays anonymous. The admin list included the resident
 * (name and flat) on every row, anonymous or not, so "anonymous" only hid
 * them in screens that remembered to. What would make this fail: an anonymous
 * row reaching the client with its resident attached.
 */
import { NotFoundException } from '@nestjs/common';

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

/*
 * Reviewing and resolving. What would make these fail: the feedback looked up
 * by id alone — the tenant extension does not scope a lookup by id, so an
 * admin could mark, and write a reply on, another society's feedback — or the
 * updated row coming back with an anonymous author's residentId.
 */
describe.each([
  ['markReviewed', 'ACKNOWLEDGED'],
  ['resolve', 'RESOLVED'],
] as const)('%s', (method, status) => {
  function setup(existing: unknown, updated: unknown = existing) {
    const prisma = {
      feedback: {
        findFirst: jest.fn().mockResolvedValue(existing),
        findUnique: jest.fn().mockResolvedValue(existing),
        update: jest.fn().mockResolvedValue(updated),
      },
    };
    return { prisma, service: new FeedbackService(prisma as any) };
  }

  it('touches feedback only in the admin’s own society', async () => {
    const { prisma, service } = setup(null);
    await expect(service[method]('f-other', 'soc-1', 'Thanks')).rejects.toThrow(NotFoundException);
    expect(prisma.feedback.findFirst).toHaveBeenCalledWith({
      where: { id: 'f-other', societyId: 'soc-1' },
    });
    expect(prisma.feedback.update).not.toHaveBeenCalled();
  });

  it('sets the status and the reply', async () => {
    const row = { id: 'f-1', societyId: 'soc-1', isAnonymous: false, residentId: 'r-1' };
    const { prisma, service } = setup(row);
    await service[method]('f-1', 'soc-1', 'Thanks');
    expect(prisma.feedback.update).toHaveBeenCalledWith({
      where: { id: 'f-1' },
      data: { status, adminReply: 'Thanks' },
    });
  });

  it('keeps an anonymous author anonymous in the reply', async () => {
    const row = { id: 'f-1', societyId: 'soc-1', isAnonymous: true, residentId: 'r-1' };
    const { service } = setup(row);
    const out = await service[method]('f-1', 'soc-1');
    expect(out).not.toHaveProperty('residentId');
    expect(out).toMatchObject({ resident: null });
  });
});
