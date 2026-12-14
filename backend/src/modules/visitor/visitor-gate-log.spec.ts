/**
 * The guard's gate log: GET /staff/visitors?view=inside|today|expected,
 * served by VisitorService.listForSociety.
 *
 * What would make these fail: "Inside now" missing someone who came in
 * yesterday and is still inside, or listing someone who has left; "Today"
 * starting at the server's UTC midnight (05:30 IST), which dropped every
 * visitor between midnight and 05:30; "Expected" listing a pass that has run
 * out; any view reaching another society's visitors.
 */
import { VisitorStatus } from '@prisma/client';

import { VisitorService } from './visitor.service';
import { makePrismaMock } from '../../../test/helpers/prisma-mock';

// 01:30 IST on 15 Dec — after IST midnight, before UTC midnight.
const NOW = new Date('2026-12-14T20:00:00.000Z');
const IST_TODAY = {
  gte: new Date('2026-12-14T18:30:00.000Z'),
  lt: new Date('2026-12-15T18:30:00.000Z'),
};

describe('VisitorService.listForSociety — the gate log views', () => {
  const prisma = makePrismaMock(['visitor', 'resident']) as any;
  let service: VisitorService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.visitor.findMany.mockResolvedValue([]);
    service = new VisitorService(
      prisma,
      { emitVisitorArrived: jest.fn() } as any,
      {
        send: jest.fn(),
      } as any,
    );
  });

  const where = () => prisma.visitor.findMany.mock.calls[0][0].where;

  it('inside: checked in and not checked out, whenever they came', async () => {
    await service.listForSociety('soc-1', { view: 'inside' }, NOW);
    expect(where()).toEqual({
      resident: { flat: { societyId: 'soc-1' } },
      status: VisitorStatus.CHECKED_IN,
      exitAt: null,
    });
    expect(prisma.visitor.findMany.mock.calls[0][0].orderBy).toEqual({ entryAt: 'desc' });
  });

  it('today: from IST midnight, not the server clock’s midnight', async () => {
    await service.listForSociety('soc-1', { view: 'today' }, NOW);
    expect(where()).toEqual({
      resident: { flat: { societyId: 'soc-1' } },
      createdAt: IST_TODAY,
    });
  });

  it('the old date=today filter uses the IST day too', async () => {
    await service.listForSociety('soc-1', { approvalStatus: 'PENDING', date: 'today' }, NOW);
    expect(where()).toEqual({
      resident: { flat: { societyId: 'soc-1' } },
      approvalStatus: 'PENDING',
      createdAt: IST_TODAY,
    });
  });

  it('expected: passes still EXPECTED whose window covers today and has not run out', async () => {
    await service.listForSociety('soc-1', { view: 'expected' }, NOW);
    expect(where()).toEqual({
      resident: { flat: { societyId: 'soc-1' } },
      status: VisitorStatus.EXPECTED,
      AND: [
        { OR: [{ validFrom: null }, { validFrom: { lt: IST_TODAY.lt } }] },
        { OR: [{ validUntil: null }, { validUntil: { gte: NOW } }] },
      ],
    });
  });

  it.each(['inside', 'today', 'expected'] as const)(
    '%s never reaches beyond the guard’s society',
    async (view) => {
      await service.listForSociety('soc-1', { view }, NOW);
      expect(where().resident).toEqual({ flat: { societyId: 'soc-1' } });
    },
  );

  it('each row says what kind of visitor it is and when they came in', async () => {
    prisma.visitor.findMany.mockResolvedValue([
      {
        id: 'v1',
        name: 'Asha',
        type: 'DELIVERY',
        status: VisitorStatus.CHECKED_IN,
        approvalStatus: 'APPROVED',
        entryAt: new Date('2026-12-14T19:00:00.000Z'),
        exitAt: null,
        createdAt: new Date('2026-12-14T18:55:00.000Z'),
        resident: { user: { name: 'R' }, flat: { block: 'A', number: '101' } },
      },
    ]);
    const [row] = await service.listForSociety('soc-1', { view: 'inside' }, NOW);
    expect(row).toMatchObject({
      id: 'v1',
      type: 'DELIVERY',
      status: 'CHECKED_IN',
      checkedInAt: new Date('2026-12-14T19:00:00.000Z'),
      checkedOutAt: null,
    });
  });
});
