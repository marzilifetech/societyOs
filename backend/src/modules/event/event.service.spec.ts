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
  event: { create: jest.fn(), findFirst: jest.fn(), update: jest.fn(), delete: jest.fn() },
  eventRegistration: { findMany: jest.fn().mockResolvedValue([]), deleteMany: jest.fn() },
  eventFeedback: { deleteMany: jest.fn() },
};

describe('EventService notifications', () => {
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

  it('create sends EVENT_CREATED push to society residents', async () => {
    mockPrisma.event.create.mockResolvedValue({
      id: 'e1',
      title: 'Diwali Bash',
      description: 'Fun',
      venue: 'Hall',
      date: new Date(),
    });

    await service.create('s1', { title: 'Diwali Bash', date: '2026-11-01' });
    await new Promise((r) => setImmediate(r));

    expect(mockPush.sendToSociety).toHaveBeenCalledWith(
      's1',
      'RESIDENT',
      expect.objectContaining({ category: 'community' }),
      expect.objectContaining({ type: 'EVENT_CREATED' }),
    );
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
