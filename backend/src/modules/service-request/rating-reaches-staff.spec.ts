/**
 * A resident's rating reaches the staff member who did the work (BRD 4.3.1,
 * 4.3.2, 4.3.4, story SS-05).
 *
 * The staff app's Reviews screen, its performance score and the admin
 * leaderboard all read StaffReview, but nothing wrote one: the rating stayed
 * on the service request, so every staff member's reviews were empty outside
 * seeded data.
 */
import { ServiceRequestStatus } from '@prisma/client';

import { ServiceRequestService } from './service-request.service';

const RESIDENT = {
  id: 'res-1',
  userId: 'u-res',
  flatId: 'flat-1',
  user: { name: 'Asha Rao' },
  flat: { id: 'flat-1', block: 'B', number: '204' },
};

const STAFF = [
  { id: 'sm-1', userId: 'u-sm-1', societyId: 'soc-1' },
  { id: 'sm-2', userId: 'u-sm-2', societyId: 'soc-1' },
  { id: 'sm-x', userId: 'u-sm-x', societyId: 'soc-other' },
];

function request(extra: Record<string, unknown> = {}) {
  return {
    id: 'sr-1',
    societyId: 'soc-1',
    residentId: 'res-1',
    category: 'Plumbing',
    status: ServiceRequestStatus.COMPLETED,
    assignedToIds: ['sm-1', 'sm-2'],
    ratedAt: null,
    deletedAt: null,
    photos: [],
    notes: [],
    ...extra,
  };
}

function setup(sr = request(), opts: { claimed?: number; reviewFails?: boolean } = {}) {
  const prisma: any = {
    resident: { findUnique: jest.fn().mockResolvedValue(RESIDENT) },
    flat: { findUnique: jest.fn().mockResolvedValue({ id: 'flat-1', societyId: 'soc-1' }) },
    serviceRequest: {
      findUnique: jest.fn().mockResolvedValue(sr),
      updateMany: jest.fn().mockResolvedValue({ count: opts.claimed ?? (sr.ratedAt ? 0 : 1) }),
      update: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ ...sr, ...data })),
    },
    staffMember: {
      findMany: jest
        .fn()
        .mockImplementation(({ where }: any) =>
          Promise.resolve(
            STAFF.filter(
              (s) =>
                where.id.in.includes(s.id) &&
                (where.societyId === undefined || s.societyId === where.societyId),
            ),
          ),
        ),
    },
    staffReview: {
      createMany: opts.reviewFails
        ? jest.fn().mockRejectedValue(new Error('db down'))
        : jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ count: data.length })),
    },
  };
  const push = { send: jest.fn().mockResolvedValue({ ok: true }), sendToSociety: jest.fn() };
  const service = new ServiceRequestService(
    prisma,
    {} as any,
    { emitToSociety: jest.fn(), emitToUser: jest.fn() } as any,
    { notifyUser: jest.fn() } as any,
    push as any,
  );
  const warn = jest.spyOn((service as any).logger, 'error').mockImplementation(() => undefined);
  return { prisma, push, service, warn };
}

describe('ServiceRequestService.rate — the rating reaches the staff', () => {
  it('a first rating becomes a review for each staff member who did the work', async () => {
    const { prisma, service } = setup();
    await service.rate('sr-1', 'u-res', 'soc-1', { rating: 4, note: 'Quick and tidy' });
    expect(prisma.staffReview.createMany).toHaveBeenCalledWith({
      data: [
        { staffId: 'sm-1', residentId: 'res-1', rating: 4, comment: 'Quick and tidy' },
        { staffId: 'sm-2', residentId: 'res-1', rating: 4, comment: 'Quick and tidy' },
      ],
    });
  });

  it('keeps the rating on the request, as before', async () => {
    const { prisma, service } = setup();
    const out: any = await service.rate('sr-1', 'u-res', 'soc-1', { rating: 4 });
    expect(prisma.serviceRequest.update).toHaveBeenCalledWith({
      where: { id: 'sr-1' },
      data: { rating: 4, ratingNote: undefined, ratedAt: expect.any(Date) },
    });
    expect(out.rating).toBe(4);
  });

  it('a rating with no words stores no comment', async () => {
    const { prisma, service } = setup();
    await service.rate('sr-1', 'u-res', 'soc-1', { rating: 5, note: '   ' });
    expect(prisma.staffReview.createMany.mock.calls[0][0].data[0].comment).toBeNull();
  });

  it('tells each of them who rated, how, and for what', async () => {
    const { push, service } = setup();
    await service.rate('sr-1', 'u-res', 'soc-1', { rating: 4, note: 'Quick and tidy' });
    expect(push.send).toHaveBeenCalledTimes(2);
    expect(push.send.mock.calls.map((c) => c[0])).toEqual(['u-sm-1', 'u-sm-2']);
    const [, payload, data] = push.send.mock.calls[0];
    expect(payload).toEqual(
      expect.objectContaining({
        title: 'Asha Rao rated your work 4 out of 5',
        body: '“Quick and tidy” · Plumbing, B-204',
        category: 'staff_tasks',
      }),
    );
    // 'review' is the type the staff app routes to its Reviews screen.
    expect(data).toEqual(expect.objectContaining({ type: 'review', entityId: 'sr-1' }));
  });

  it('without words, the push says where to read it', async () => {
    const { push, service } = setup();
    await service.rate('sr-1', 'u-res', 'soc-1', { rating: 5 });
    expect(push.send.mock.calls[0][1].body).toBe('Plumbing, B-204 · Open Reviews to see it');
  });

  it('only the first rating counts: a changed one updates the request, with no second review or push', async () => {
    const { prisma, push, service } = setup(request({ ratedAt: new Date('2026-12-01') }));
    await service.rate('sr-1', 'u-res', 'soc-1', { rating: 2 });
    expect(prisma.serviceRequest.update).toHaveBeenCalled();
    expect(prisma.staffReview.createMany).not.toHaveBeenCalled();
    expect(push.send).not.toHaveBeenCalled();
  });

  it('two taps at once write one set of reviews: the first rating is claimed atomically', async () => {
    const { prisma, push, service } = setup(request(), { claimed: 0 });
    await service.rate('sr-1', 'u-res', 'soc-1', { rating: 4 });
    expect(prisma.serviceRequest.updateMany).toHaveBeenCalledWith({
      where: { id: 'sr-1', ratedAt: null },
      data: { ratedAt: expect.any(Date) },
    });
    expect(prisma.staffReview.createMany).not.toHaveBeenCalled();
    expect(push.send).not.toHaveBeenCalled();
  });

  it('never writes a review for, or tells, a staff member of another society', async () => {
    const { prisma, push, service } = setup(request({ assignedToIds: ['sm-1', 'sm-x'] }));
    await service.rate('sr-1', 'u-res', 'soc-1', { rating: 3 });
    expect(prisma.staffMember.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { in: ['sm-1', 'sm-x'] }, societyId: 'soc-1' }),
      }),
    );
    expect(prisma.staffReview.createMany.mock.calls[0][0].data).toEqual([
      expect.objectContaining({ staffId: 'sm-1' }),
    ]);
    expect(push.send.mock.calls.map((c) => c[0])).toEqual(['u-sm-1']);
  });

  it('a request nobody was assigned to writes no review', async () => {
    const { prisma, push, service } = setup(request({ assignedToIds: [] }));
    await service.rate('sr-1', 'u-res', 'soc-1', { rating: 5 });
    expect(prisma.staffReview.createMany).not.toHaveBeenCalled();
    expect(push.send).not.toHaveBeenCalled();
  });

  it('if the reviews cannot be written, the rating still stands and the failure is logged', async () => {
    const { push, service, warn } = setup(request(), { reviewFails: true });
    await expect(service.rate('sr-1', 'u-res', 'soc-1', { rating: 4 })).resolves.toEqual(
      expect.objectContaining({ rating: 4 }),
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('sr-1'));
    expect(push.send).not.toHaveBeenCalled();
  });
});
