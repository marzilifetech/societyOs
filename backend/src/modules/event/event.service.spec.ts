import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { EventService } from './event.service';
import { PushService } from '../../common/notification/push.service';
import { PrismaService } from '../../prisma/prisma.service';

const mockPush = {
  send: jest.fn(),
  sendToSociety: jest.fn(),
};
const mockPrisma: Record<string, any> = {
  event: {
    create: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  eventRegistration: {
    findMany: jest.fn().mockResolvedValue([]),
    findFirst: jest.fn(),
    delete: jest.fn(),
    update: jest.fn(),
    deleteMany: jest.fn(),
  },
  eventFeedback: { deleteMany: jest.fn() },
  resident: { findUnique: jest.fn() },
};

/** Lets the fire-and-forget fan-outs run before asserting nothing went out. */
const settle = () => new Promise((r) => setImmediate(r));

/**
 * The resident app shows Marzi's events only (Dec 2026). Society events are
 * still run by the society's admin, but a push about one would open a screen
 * residents no longer have — so none is sent.
 *
 * What would make these fail: any push.send / push.sendToSociety coming back
 * on create, cancel or waitlist promotion; or the event itself no longer
 * being created, cancelled, promoted or listed.
 */
describe('EventService sends residents no society-event pushes', () => {
  let service: EventService;

  beforeEach(async () => {
    const m: TestingModule = await Test.createTestingModule({
      providers: [
        EventService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: PushService, useValue: mockPush },
      ],
    }).compile();
    service = m.get(EventService);
    jest.clearAllMocks();
    mockPush.send.mockResolvedValue({ ok: true });
    mockPush.sendToSociety.mockResolvedValue({ sent: 0, failed: 0, cleaned: 0 });
  });

  it('creating a society event sends no resident push', async () => {
    mockPrisma.event.create.mockResolvedValue({
      id: 'e1',
      title: 'Diwali Bash',
      description: 'Fun',
      venue: 'Hall',
      date: new Date(),
    });

    await service.create('s1', { title: 'Diwali Bash', date: '2026-11-01' });
    await settle();

    expect(mockPush.sendToSociety).not.toHaveBeenCalled();
    expect(mockPush.send).not.toHaveBeenCalled();
  });

  it('cancelling sends no resident push, even to those registered', async () => {
    mockPrisma.event.findFirst.mockResolvedValue({ id: 'e1', societyId: 's1', title: 'Yoga' });
    mockPrisma.event.update.mockResolvedValue({ id: 'e1', status: 'CANCELLED' });
    mockPrisma.eventRegistration.findMany.mockResolvedValue([
      { resident: { userId: 'u1' } },
      { resident: { userId: 'u2' } },
    ]);

    const cancelled = await service.cancelEvent('e1', 's1');
    await settle();

    expect(cancelled).toEqual(expect.objectContaining({ status: 'CANCELLED' }));
    expect(mockPush.send).not.toHaveBeenCalled();
    expect(mockPush.sendToSociety).not.toHaveBeenCalled();
  });

  it('waitlist promotion still promotes, and sends no resident push', async () => {
    mockPrisma.resident.findUnique.mockResolvedValue({ id: 'r1', userId: 'u1' });
    mockPrisma.eventRegistration.delete.mockResolvedValue({ id: 'g1', waitlisted: false });
    mockPrisma.eventRegistration.findFirst.mockResolvedValue({ id: 'g2', waitlisted: true });
    mockPrisma.eventRegistration.update.mockResolvedValue({
      id: 'g2',
      waitlisted: false,
      resident: { userId: 'u2' },
      event: { title: 'Yoga' },
    });

    await service.cancelRegistration('e1', 'u1');
    await settle();

    expect(mockPrisma.eventRegistration.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'g2' }, data: { waitlisted: false } }),
    );
    expect(mockPush.send).not.toHaveBeenCalled();
  });

  it('the event is still created and listed for admin', async () => {
    mockPrisma.event.create.mockResolvedValue({ id: 'e1', title: 'Yoga', date: new Date() });
    await service.create('s1', { title: 'Yoga', date: '2026-11-01', venue: 'Lawn' });
    expect(mockPrisma.event.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ societyId: 's1', title: 'Yoga', status: 'PUBLISHED' }),
    });

    mockPrisma.event.findMany.mockResolvedValue([
      { id: 'e1', title: 'Yoga', date: new Date(), category: null, _count: { registrations: 0 } },
    ]);
    const listed = await service.getEvents('s1');
    expect(mockPrisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { societyId: 's1', status: 'PUBLISHED' } }),
    );
    expect(listed.map((e) => e.id)).toEqual(['e1']);
  });
});

/**
 * The admin actions found the event by id alone: the tenant extension does
 * not scope findUnique or update by id, so an admin of one society could
 * cancel, edit or delete another society's event.
 */
describe('EventService admin actions stay in the caller society', () => {
  let service: EventService;
  const event = { id: 'e1', societyId: 's1', title: 'Yoga', date: new Date() };

  beforeEach(async () => {
    const m: TestingModule = await Test.createTestingModule({
      providers: [
        EventService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: PushService, useValue: mockPush },
      ],
    }).compile();
    service = m.get(EventService);
    jest.clearAllMocks();
    mockPrisma.eventRegistration.findMany.mockResolvedValue([]);
  });

  it.each([
    ['cancelEvent', (s: EventService) => s.cancelEvent('e1', 's2')],
    ['update', (s: EventService) => s.update('e1', { title: 'Taken' }, 's2')],
    ['remove', (s: EventService) => s.remove('e1', 's2')],
  ])('%s refuses an event of another society', async (_name, act) => {
    mockPrisma.event.findFirst.mockResolvedValue(null);

    await expect(act(service)).rejects.toBeInstanceOf(NotFoundException);
    expect(mockPrisma.event.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'e1', societyId: 's2' } }),
    );
    expect(mockPrisma.event.update).not.toHaveBeenCalled();
    expect(mockPrisma.event.delete).not.toHaveBeenCalled();
    expect(mockPrisma.eventRegistration.deleteMany).not.toHaveBeenCalled();
  });

  it('cancels its own society event', async () => {
    mockPrisma.event.findFirst.mockResolvedValue(event);
    mockPrisma.event.update.mockResolvedValue({ ...event, status: 'CANCELLED' });

    await service.cancelEvent('e1', 's1');

    expect(mockPrisma.event.update).toHaveBeenCalledWith({
      where: { id: 'e1' },
      data: { status: 'CANCELLED' },
    });
  });
});
