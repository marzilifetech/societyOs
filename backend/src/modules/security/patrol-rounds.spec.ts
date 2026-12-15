import { ConflictException, ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';

import { SecurityController } from './security.controller';
import { SecurityService } from './security.service';
import { StaffController } from '../staff/staff.controller';
import { StaffService } from '../staff/staff.service';

/**
 * Patrol rounds (BRD §3.1.2): a guard starts a round, walks, completes it
 * with notes; the app lists their own last 30 days, the open one first.
 *
 * What would make these fail: a second round opened while one is running;
 * one guard closing another's round; a finished round closed again (its
 * duration overwritten); another society's round touched; GET /staff/rounds
 * back to an empty placeholder, or listing other guards' or other
 * societies' rounds, or dropping an open round older than 30 days.
 */
const GUARD = { id: 'sm-1', userId: 'u-guard', societyId: 'soc1' };

describe('starting a round', () => {
  const prisma = {
    staffMember: { findFirst: jest.fn() },
    securityRound: { findFirst: jest.fn(), create: jest.fn() },
  };
  const service = new SecurityService(prisma as any, {} as any);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.staffMember.findFirst.mockResolvedValue(GUARD);
    prisma.securityRound.create.mockImplementation(async ({ data }: any) => ({
      id: 'r-new',
      ...data,
    }));
  });

  it('opens one for this guard in this society', async () => {
    prisma.securityRound.findFirst.mockResolvedValue(null);
    await expect(service.startRound('soc1', 'u-guard')).resolves.toMatchObject({ id: 'r-new' });
    expect(prisma.securityRound.create).toHaveBeenCalledWith({
      data: { societyId: 'soc1', staffId: 'sm-1', status: 'IN_PROGRESS' },
    });
  });

  it('refuses a second while this guard has one in progress', async () => {
    prisma.securityRound.findFirst.mockResolvedValue({ id: 'r-open', status: 'IN_PROGRESS' });
    const err = await service.startRound('soc1', 'u-guard').catch((e) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(err.getResponse()).toMatchObject({ code: 'ROUND_IN_PROGRESS' });
    expect(prisma.securityRound.findFirst).toHaveBeenCalledWith({
      where: { societyId: 'soc1', staffId: 'sm-1', status: 'IN_PROGRESS' },
    });
    expect(prisma.securityRound.create).not.toHaveBeenCalled();
  });
});

describe('completing a round', () => {
  const started = new Date('2026-12-14T09:00:00Z');
  const prisma = {
    securityRound: { findUnique: jest.fn(), update: jest.fn() },
  };
  const service = new SecurityService(prisma as any, {} as any);
  const guard = { sub: 'u-guard', role: UserRole.STAFF };

  const round = (over: object = {}) => ({
    id: 'r1',
    societyId: 'soc1',
    staffId: 'sm-1',
    status: 'IN_PROGRESS',
    startedAt: started,
    staff: { userId: 'u-guard' },
    ...over,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2026-12-14T09:25:20Z'));
    prisma.securityRound.update.mockImplementation(async ({ data }: any) => ({
      id: 'r1',
      ...data,
    }));
  });
  afterEach(() => jest.useRealTimers());

  it('closes the guard’s own round with its duration and notes', async () => {
    prisma.securityRound.findUnique.mockResolvedValue(round());
    await service.completeRound('r1', 'soc1', guard, 'All clear, B block gate locked');
    expect(prisma.securityRound.update).toHaveBeenCalledWith({
      where: { id: 'r1' },
      data: {
        status: 'COMPLETED',
        completedAt: new Date('2026-12-14T09:25:20Z'),
        durationMin: 25,
        notes: 'All clear, B block gate locked',
      },
    });
  });

  it('refuses another guard’s round', async () => {
    prisma.securityRound.findUnique.mockResolvedValue(round({ staff: { userId: 'u-other' } }));
    const err = await service.completeRound('r1', 'soc1', guard, undefined).catch((e) => e);
    expect(err).toBeInstanceOf(ForbiddenException);
    expect(err.getResponse()).toMatchObject({ code: 'ROUND_NOT_YOURS' });
    expect(prisma.securityRound.update).not.toHaveBeenCalled();
  });

  it('lets an admin close any guard’s round in their society', async () => {
    prisma.securityRound.findUnique.mockResolvedValue(round({ staff: { userId: 'u-other' } }));
    await service.completeRound('r1', 'soc1', { sub: 'u-admin', role: UserRole.ADMIN }, undefined);
    expect(prisma.securityRound.update).toHaveBeenCalled();
  });

  it('refuses a round that is already finished, keeping its duration', async () => {
    prisma.securityRound.findUnique.mockResolvedValue(
      round({ status: 'COMPLETED', durationMin: 18 }),
    );
    const err = await service.completeRound('r1', 'soc1', guard, 'again').catch((e) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(err.getResponse()).toMatchObject({ code: 'ROUND_NOT_IN_PROGRESS' });
    expect(prisma.securityRound.update).not.toHaveBeenCalled();
  });

  it('never touches another society’s round', async () => {
    prisma.securityRound.findUnique.mockResolvedValue(round({ societyId: 'soc2' }));
    const err = await service.completeRound('r1', 'soc1', guard, undefined).catch((e) => e);
    expect(err).toBeInstanceOf(ForbiddenException);
    expect(err.getResponse()).toMatchObject({ code: 'CROSS_TENANT_ACCESS' });
    expect(prisma.securityRound.update).not.toHaveBeenCalled();
  });
});

describe('GET /staff/rounds — the guard’s own rounds', () => {
  const prisma = {
    staffMember: { findUnique: jest.fn() },
    securityRound: { findMany: jest.fn() },
  };
  const service = new StaffService(prisma as any, {} as any, {} as any, {} as any);

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2026-12-14T10:00:00Z'));
  });
  afterEach(() => jest.useRealTimers());

  it('lists this guard’s rounds in this society from the last 30 days, and any still open', async () => {
    prisma.staffMember.findUnique.mockResolvedValue(GUARD);
    prisma.securityRound.findMany.mockResolvedValue([]);
    await service.getMyRounds('u-guard', 'soc1');
    const args = prisma.securityRound.findMany.mock.calls[0][0];
    expect(args.where).toEqual({
      societyId: 'soc1',
      staffId: 'sm-1',
      OR: [{ status: 'IN_PROGRESS' }, { startedAt: { gte: new Date('2026-11-14T10:00:00Z') } }],
    });
  });

  it('puts the round in progress first', async () => {
    prisma.staffMember.findUnique.mockResolvedValue(GUARD);
    prisma.securityRound.findMany.mockResolvedValue([
      { id: 'done', status: 'COMPLETED', startedAt: new Date('2026-12-14T08:00:00Z') },
      { id: 'open', status: 'IN_PROGRESS', startedAt: new Date('2026-12-13T22:00:00Z') },
      { id: 'older', status: 'COMPLETED', startedAt: new Date('2026-12-12T08:00:00Z') },
    ]);
    const { items } = await service.getMyRounds('u-guard', 'soc1');
    expect(items.map((r: { id: string }) => r.id)).toEqual(['open', 'done', 'older']);
  });

  it('is empty for someone who is not staff in this society', async () => {
    prisma.staffMember.findUnique.mockResolvedValue({ ...GUARD, societyId: 'soc2' });
    await expect(service.getMyRounds('u-guard', 'soc1')).resolves.toEqual({ items: [] });
    prisma.staffMember.findUnique.mockResolvedValue(null);
    await expect(service.getMyRounds('u-guard', 'soc1')).resolves.toEqual({ items: [] });
    expect(prisma.securityRound.findMany).not.toHaveBeenCalled();
  });
});

describe('the controllers pass who is asking', () => {
  it('GET /staff/rounds asks for the caller’s own rounds in their society', async () => {
    const staffService = { getMyRounds: jest.fn().mockResolvedValue({ items: [] }) };
    const controller = new StaffController(staffService as any, {} as any);
    await (controller as any).getPatrolRounds({ sub: 'u-guard', role: 'STAFF' }, 'soc1');
    expect(staffService.getMyRounds).toHaveBeenCalledWith('u-guard', 'soc1');
  });

  it('PATCH /security/rounds/:id/complete passes the caller and the notes', async () => {
    const securityService = { completeRound: jest.fn().mockResolvedValue({}) };
    const controller = new SecurityController(securityService as any);
    const user = { sub: 'u-guard', role: 'STAFF' };
    await controller.completeRound('r1', 'soc1', user as any, { notes: 'All clear' });
    expect(securityService.completeRound).toHaveBeenCalledWith('r1', 'soc1', user, 'All clear');
  });
});
