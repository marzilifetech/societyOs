/**
 * "12 / 10 registered": an event's registration count included the waitlist.
 * The list and the event screen now count confirmed seats only; register()
 * still counts every row, so a newcomer still queues behind the waitlist.
 *
 * What would make these fail: either read counting waitlisted rows again.
 */
import { EventService } from './event.service';

const DATE = new Date('2026-12-20T13:30:00.000Z');

function setup() {
  const event = {
    id: 'ev1',
    date: DATE,
    category: 'SOCIAL',
    capacity: 10,
    _count: { registrations: 10 },
    registrations: [],
  };
  const prisma = {
    event: {
      findMany: jest.fn().mockResolvedValue([event]),
      findFirst: jest.fn().mockResolvedValue(event),
    },
    resident: { findFirst: jest.fn().mockResolvedValue(null), findUnique: jest.fn() },
  };
  const service = new EventService(prisma as any, {} as any);
  return { prisma, service };
}

const CONFIRMED_ONLY = {
  _count: { select: { registrations: { where: { waitlisted: false } } } },
};

it('the event list counts confirmed seats, not the waitlist', async () => {
  const { prisma, service } = setup();
  await service.getEvents('soc-1');
  expect(prisma.event.findMany).toHaveBeenCalledWith(
    expect.objectContaining({ include: expect.objectContaining(CONFIRMED_ONLY) }),
  );
});

it('the event screen counts confirmed seats, not the waitlist', async () => {
  const { prisma, service } = setup();
  await service.getEventForViewer('ev1', 'soc-1');
  expect(prisma.event.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({ include: expect.objectContaining(CONFIRMED_ONLY) }),
  );
});
