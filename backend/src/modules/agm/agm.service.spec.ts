import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AgmService } from './agm.service';
import { PushService } from '../../common/notification/push.service';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * AGM voting. What would make these fail: a resident voting on another
 * society's resolution, or after its deadline; a second ballot replacing the
 * first; two ballots cast at once where one overwrites the other (the votes
 * are one JSON map, read then written back); results that count the stored
 * deadline as a vote, hand every resident's ballot to the caller, or lack the
 * `resolutionId` and counts the admin console reads.
 */
describe('AgmService — voting', () => {
  let service: AgmService;
  const prisma = {
    agmMeeting: { findFirst: jest.fn(), findUnique: jest.fn() },
    agmResolution: { findFirst: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn() },
    resident: { findUnique: jest.fn(), findFirst: jest.fn() },
  } as any;
  const push = { sendToSociety: jest.fn().mockResolvedValue({}) };

  const NOW = new Date('2026-12-07T07:00:00.000Z');
  const resolution = (votes: Record<string, unknown> = {}, status = 'UPCOMING') => ({
    id: 'res-1',
    meetingId: 'm-1',
    title: 'Repaint the building',
    description: 'Exterior repaint before the monsoon.',
    votes: { __deadline: '2026-12-10T12:30:00.000Z', ...votes },
    meeting: { status },
  });

  beforeEach(async () => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    jest.clearAllMocks();
    prisma.resident.findUnique.mockResolvedValue({ id: 'r-me', user: { societyId: 'soc-1' } });
    prisma.agmResolution.updateMany.mockResolvedValue({ count: 1 });
    const moduleRef = await Test.createTestingModule({
      providers: [
        AgmService,
        { provide: PrismaService, useValue: prisma },
        { provide: PushService, useValue: push },
      ],
    }).compile();
    service = moduleRef.get(AgmService);
  });
  afterEach(() => jest.useRealTimers());

  describe('casting a vote', () => {
    it('looks the resolution up within the caller’s society only', async () => {
      prisma.agmResolution.findFirst.mockResolvedValue(null);
      await expect(
        service.castResolutionVote('res-other', 'u-1', 'soc-1', 'FOR' as any),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.agmResolution.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'res-other', meeting: { societyId: 'soc-1' } } }),
      );
      expect(prisma.agmResolution.updateMany).not.toHaveBeenCalled();
    });

    it('records the ballot, and returns counts without anyone’s ballot', async () => {
      prisma.agmResolution.findFirst.mockResolvedValue(resolution({ 'r-other': 'AGAINST' }));
      const out = await service.castResolutionVote('res-1', 'u-1', 'soc-1', 'FOR' as any);

      expect(prisma.agmResolution.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'res-1',
          votes: { equals: { __deadline: '2026-12-10T12:30:00.000Z', 'r-other': 'AGAINST' } },
        },
        data: {
          votes: { __deadline: '2026-12-10T12:30:00.000Z', 'r-other': 'AGAINST', 'r-me': 'FOR' },
        },
      });
      expect(out).toMatchObject({ forCount: 1, againstCount: 1, myVote: 'FOR' });
      expect(out).not.toHaveProperty('votes');
    });

    it('refuses a second ballot', async () => {
      prisma.agmResolution.findFirst.mockResolvedValue(resolution({ 'r-me': 'AGAINST' }));
      await expect(
        service.castResolutionVote('res-1', 'u-1', 'soc-1', 'FOR' as any),
      ).rejects.toThrow(ConflictException);
      expect(prisma.agmResolution.updateMany).not.toHaveBeenCalled();
    });

    it('refuses a ballot after the deadline', async () => {
      prisma.agmResolution.findFirst.mockResolvedValue(
        resolution({ __deadline: '2026-12-06T12:30:00.000Z' }),
      );
      await expect(
        service.castResolutionVote('res-1', 'u-1', 'soc-1', 'FOR' as any),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.agmResolution.updateMany).not.toHaveBeenCalled();
    });

    it('refuses a ballot once the meeting is completed', async () => {
      prisma.agmResolution.findFirst.mockResolvedValue(resolution({}, 'COMPLETED'));
      await expect(
        service.castResolutionVote('res-1', 'u-1', 'soc-1', 'FOR' as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('keeps a ballot cast at the same moment: it retries on the newer votes', async () => {
      prisma.agmResolution.findFirst
        .mockResolvedValueOnce(resolution())
        .mockResolvedValueOnce(resolution({ 'r-other': 'AGAINST' }));
      prisma.agmResolution.updateMany
        .mockResolvedValueOnce({ count: 0 })
        .mockResolvedValueOnce({ count: 1 });

      await service.castResolutionVote('res-1', 'u-1', 'soc-1', 'FOR' as any);

      expect(prisma.agmResolution.updateMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: {
            votes: {
              __deadline: '2026-12-10T12:30:00.000Z',
              'r-other': 'AGAINST',
              'r-me': 'FOR',
            },
          },
        }),
      );
    });
  });

  describe('the older per-meeting vote route', () => {
    it('only takes a resolution of that meeting, in the caller’s society, once', async () => {
      prisma.agmResolution.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.vote('m-1', 'u-1', 'soc-1', { resolutionId: 'res-x', vote: 'FOR' as any }),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.agmResolution.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'res-x', meetingId: 'm-1', meeting: { societyId: 'soc-1' } },
        }),
      );

      prisma.agmResolution.findFirst
        .mockResolvedValueOnce({ id: 'res-1' })
        .mockResolvedValueOnce(resolution({ 'r-me': 'FOR' }));
      await expect(
        service.vote('m-1', 'u-1', 'soc-1', { resolutionId: 'res-1', vote: 'AGAINST' as any }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('results', () => {
    it('are the caller’s society’s, counted without the deadline, ballots kept secret', async () => {
      prisma.agmMeeting.findFirst.mockResolvedValue({
        id: 'm-1',
        resolutions: [resolution({ 'r-1': 'FOR', 'r-2': 'FOR', 'r-3': 'ABSTAIN' })],
      });
      const [r] = (await service.getResults('m-1', 'soc-1')) as any[];

      expect(prisma.agmMeeting.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'm-1', societyId: 'soc-1' } }),
      );
      expect(r).toMatchObject({
        resolutionId: 'res-1',
        forCount: 2,
        againstCount: 0,
        abstainCount: 1,
        voteSummary: { FOR: 2, AGAINST: 0, ABSTAIN: 1, total: 3 },
      });
      expect(r).not.toHaveProperty('votes');
    });

    it('are not found for another society’s meeting', async () => {
      prisma.agmMeeting.findFirst.mockResolvedValue(null);
      await expect(service.getResults('m-other', 'soc-1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('a proxy', () => {
    it('must live in the caller’s society', async () => {
      prisma.agmResolution.findFirst.mockResolvedValue(resolution());
      prisma.resident.findFirst.mockResolvedValue(null);
      await expect(service.assignProxy('res-1', 'u-1', 'soc-1', 'r-elsewhere')).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.resident.findFirst).toHaveBeenCalledWith({
        where: { id: 'r-elsewhere', user: { societyId: 'soc-1' } },
        select: { id: true },
      });
      expect(prisma.agmResolution.updateMany).not.toHaveBeenCalled();
    });
  });
});
