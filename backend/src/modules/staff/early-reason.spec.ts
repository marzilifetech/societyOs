import { ConflictException, NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { EarlyReasonDto } from './dto/staff.dto';
import { StaffController } from './staff.controller';
import { StaffService } from './staff.service';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';

/**
 * Leaving before the shift ends (BRD §4.1): the server marks the check-out
 * early; the guard then tells their supervisor why, as with a late check-in.
 *
 * What would make these fail: a reason stored on a check-out that was not
 * early, on another staff member's day, or before any check-out; a night
 * shift's check-out (yesterday's record) missed; a one-word or very long
 * reason stored; the route open to anyone but staff.
 */
const ist = (s: string) => new Date(`${s}+05:30`);

function setup() {
  const prisma: any = {
    staffMember: { findUnique: jest.fn().mockResolvedValue({ id: 'sm1', userId: 'u1' }) },
    staffAttendance: {
      findFirst: jest.fn(),
      update: jest.fn(async (a) => ({ id: a.where.id, ...a.data })),
    },
  };
  const svc = new StaffService(prisma, {} as any, {} as any, {} as any);
  return { prisma, svc };
}

afterEach(() => jest.useRealTimers());

describe('submitEarlyReason', () => {
  it('stores the reason on this staff member’s latest early check-out, today or a night shift’s', async () => {
    jest.useFakeTimers({ now: ist('2026-12-14T15:10:00') });
    const { prisma, svc } = setup();
    prisma.staffAttendance.findFirst.mockResolvedValue({
      id: 'a1',
      staffId: 'sm1',
      isEarlyDeparture: true,
      checkOut: ist('2026-12-14T15:00:00'),
    });

    await svc.submitEarlyReason('u1', 'Daughter unwell, school called');

    expect(prisma.staffAttendance.findFirst).toHaveBeenCalledWith({
      where: {
        staffId: 'sm1',
        date: {
          gte: new Date('2026-12-13T00:00:00.000Z'),
          lte: new Date('2026-12-14T00:00:00.000Z'),
        },
        checkOut: { not: null },
      },
      orderBy: { checkOut: 'desc' },
    });
    expect(prisma.staffAttendance.update).toHaveBeenCalledWith({
      where: { id: 'a1' },
      data: { earlyReason: 'Daughter unwell, school called' },
    });
  });

  it('refuses a check-out that was not early', async () => {
    const { prisma, svc } = setup();
    prisma.staffAttendance.findFirst.mockResolvedValue({ id: 'a1', isEarlyDeparture: false });
    const err = (await svc
      .submitEarlyReason('u1', 'Daughter unwell')
      .catch((e: unknown) => e)) as ConflictException;
    expect(err).toBeInstanceOf(ConflictException);
    expect(err.getResponse()).toMatchObject({ code: 'NOT_EARLY_DEPARTURE' });
    expect(prisma.staffAttendance.update).not.toHaveBeenCalled();
  });

  it('refuses before any check-out', async () => {
    const { prisma, svc } = setup();
    prisma.staffAttendance.findFirst.mockResolvedValue(null);
    const err = (await svc
      .submitEarlyReason('u1', 'Daughter unwell')
      .catch((e: unknown) => e)) as ConflictException;
    expect(err).toBeInstanceOf(NotFoundException);
    expect(err.getResponse()).toMatchObject({ code: 'NOT_CHECKED_OUT' });
    expect(prisma.staffAttendance.update).not.toHaveBeenCalled();
  });
});

describe('EarlyReasonDto', () => {
  const check = async (body: object) => {
    const dto = plainToInstance(EarlyReasonDto, body);
    return { dto, fields: (await validate(dto)).map((e) => e.property) };
  };

  it('takes a reason, trimmed', async () => {
    const { dto, fields } = await check({ reason: '  Daughter unwell  ' });
    expect(fields).toEqual([]);
    expect(dto.reason).toBe('Daughter unwell');
  });

  it.each([
    ['under five letters', { reason: 'ill' }],
    ['spaces around too little', { reason: '   ill   ' }],
    ['over 300 characters', { reason: 'x'.repeat(301) }],
    ['nothing', {}],
  ])('refuses a reason %s', async (_label, body) => {
    expect((await check(body)).fields).toEqual(['reason']);
  });
});

describe('POST /staff/check-out/early-reason', () => {
  it('is for staff, and passes the caller and the reason', async () => {
    const handler = StaffController.prototype.submitEarlyReason;
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([UserRole.STAFF]);
    expect(Reflect.getMetadata('path', handler)).toBe('check-out/early-reason');
    const staffService = { submitEarlyReason: jest.fn().mockResolvedValue({}) };
    await new StaffController(staffService as any, {} as any).submitEarlyReason(
      { sub: 'u1' } as any,
      {
        reason: 'Daughter unwell',
      },
    );
    expect(staffService.submitEarlyReason).toHaveBeenCalledWith('u1', 'Daughter unwell');
  });
});
