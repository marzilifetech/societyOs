import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { DailyHelpGateService } from './daily-help-gate.service';
import { DailyHelpQueryDto } from './dto/staff.dto';
import { StaffController } from './staff.controller';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';

/**
 * Daily help at the gate (BRD 3.1.1 "domestic help … with recurring
 * approvals"). A resident marks a helper "may come in without a call"
 * (DomesticHelp.gateAccess); the guard finds them on a list and lets them in,
 * which marks the day present on the resident's own attendance row and tells
 * the flat.
 *
 * What would make these fail: another society's helpers on the list, or a
 * helper the resident has not approved, or one they removed; the helper's
 * phone sent to the gate; a day marked on a row the resident's screen does
 * not read (a different key, or the UTC day after 6:30 pm); the flat told
 * twice for one arrival; anyone but a guard keeping the list.
 */
const ist = (s: string) => new Date(`${s}+05:30`);

const GUARD = {
  id: 'sm-1',
  userId: 'u-guard',
  societyId: 's-1',
  department: 'Security',
  categories: [],
};
const HOUSEKEEPER = { ...GUARD, department: 'Housekeeping', categories: ['HOUSEKEEPING'] };

const SUNITA = {
  id: 'dh-1',
  name: 'Sunita Devi',
  role: 'COOK',
  phone: '+919800000009',
  photoUrl: 'https://media.example.test/helpers/sunita.jpg',
  resident: { userId: 'u-res', flat: { block: 'B', number: '204' } },
};

function setup(staff: object = GUARD) {
  const prisma: any = {
    staffMember: { findUnique: jest.fn().mockResolvedValue(staff) },
    domesticHelp: { findMany: jest.fn(), findFirst: jest.fn() },
    domesticAttendance: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn() },
  };
  const push: any = { send: jest.fn().mockResolvedValue({ ok: true }) };
  const svc = new DailyHelpGateService(prisma, push);
  return { prisma, push, svc };
}

afterEach(() => jest.useRealTimers());

describe('the gate list', () => {
  it('lists the helpers residents let in without a call, in this society only', async () => {
    const { prisma, svc } = setup();
    prisma.domesticHelp.findMany.mockResolvedValue([]);
    await svc.list('u-guard', 's-1');
    const { where } = prisma.domesticHelp.findMany.mock.calls[0][0];
    expect(where).toMatchObject({
      isActive: true,
      gateAccess: true,
      resident: { flat: { societyId: 's-1' } },
    });
  });

  it('shows each with their role, flat and whether they came in today — and not their phone', async () => {
    jest.useFakeTimers({ now: ist('2026-12-14T08:05:00') });
    const { prisma, svc } = setup();
    prisma.domesticHelp.findMany.mockResolvedValue([
      { ...SUNITA, attendance: [{ status: 'PRESENT' }] },
      {
        ...SUNITA,
        id: 'dh-2',
        name: 'Raju',
        role: 'DRIVER',
        photoUrl: null,
        resident: { userId: 'u-2', flat: { block: 'A', number: '101' } },
        attendance: [],
      },
    ]);
    const rows = await svc.list('u-guard', 's-1');
    expect(rows).toEqual([
      {
        id: 'dh-1',
        name: 'Sunita Devi',
        role: 'COOK',
        photoUrl: SUNITA.photoUrl,
        flat: 'B-204',
        inToday: true,
      },
      { id: 'dh-2', name: 'Raju', role: 'DRIVER', photoUrl: null, flat: 'A-101', inToday: false },
    ]);
    const { select } = prisma.domesticHelp.findMany.mock.calls[0][0];
    expect(select.phone).toBeUndefined();
    // Today in India: the date column holds the IST day at UTC midnight.
    expect(select.attendance.where.date).toEqual(new Date('2026-12-14T00:00:00.000Z'));
  });

  it('finds a helper by name, or by flat typed as B-204', async () => {
    const { prisma, svc } = setup();
    prisma.domesticHelp.findMany.mockResolvedValue([]);
    await svc.list('u-guard', 's-1', 'b-204');
    const { where } = prisma.domesticHelp.findMany.mock.calls[0][0];
    expect(where.resident).toEqual({ flat: { societyId: 's-1' } });
    expect(where.OR).toEqual(
      expect.arrayContaining([
        { name: { contains: 'b-204', mode: 'insensitive' } },
        {
          resident: {
            flat: { block: { equals: 'b', mode: 'insensitive' }, number: { startsWith: '204' } },
          },
        },
      ]),
    );
  });

  it('only security staff keep the gate list', async () => {
    const { prisma, svc } = setup(HOUSEKEEPER);
    await expect(svc.list('u-guard', 's-1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.letIn('u-guard', 's-1', 'dh-1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.domesticHelp.findMany).not.toHaveBeenCalled();
    expect(prisma.domesticAttendance.upsert).not.toHaveBeenCalled();
  });

  it('a guard of another society is not this society’s guard', async () => {
    const { prisma, svc } = setup({ ...GUARD, societyId: 's-2' });
    await expect(svc.list('u-guard', 's-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.domesticHelp.findMany).not.toHaveBeenCalled();
  });
});

describe('letting a helper in', () => {
  it('marks today present, on the row the resident’s own screen keeps', async () => {
    jest.useFakeTimers({ now: ist('2026-12-14T08:05:00') });
    const { prisma, svc } = setup();
    prisma.domesticHelp.findFirst.mockResolvedValue(SUNITA);
    await expect(svc.letIn('u-guard', 's-1', 'dh-1')).resolves.toEqual({
      id: 'dh-1',
      inToday: true,
      alreadyIn: false,
    });
    expect(prisma.domesticAttendance.upsert).toHaveBeenCalledWith({
      where: { id: 'dh-1_2026-12-14' },
      create: {
        id: 'dh-1_2026-12-14',
        domesticHelpId: 'dh-1',
        date: new Date('2026-12-14T00:00:00.000Z'),
        status: 'PRESENT',
      },
      update: { status: 'PRESENT' },
    });
  });

  it('tells the flat who came in and when, and opens the helper when tapped', async () => {
    jest.useFakeTimers({ now: ist('2026-12-14T08:05:00') });
    const { prisma, push, svc } = setup();
    prisma.domesticHelp.findFirst.mockResolvedValue(SUNITA);
    await svc.letIn('u-guard', 's-1', 'dh-1');
    expect(push.send).toHaveBeenCalledWith(
      'u-res',
      {
        title: 'Sunita Devi (cook) came in',
        body: 'Let in at the gate at 8:05 am. Today is marked present in Daily help.',
        category: 'daily_help',
        collapseKey: 'daily-help:dh-1_2026-12-14',
      },
      { type: 'DOMESTIC_HELP_ARRIVED', entityId: 'dh-1' },
    );
  });

  it('just after midnight in India counts for the new day, not the UTC one', async () => {
    jest.useFakeTimers({ now: ist('2026-12-15T00:30:00') });
    const { prisma, svc } = setup();
    prisma.domesticHelp.findFirst.mockResolvedValue(SUNITA);
    await svc.letIn('u-guard', 's-1', 'dh-1');
    expect(prisma.domesticAttendance.upsert.mock.calls[0][0].where).toEqual({
      id: 'dh-1_2026-12-15',
    });
  });

  it('a second tap the same day neither rewrites the day nor tells the flat again', async () => {
    const { prisma, push, svc } = setup();
    prisma.domesticHelp.findFirst.mockResolvedValue(SUNITA);
    prisma.domesticAttendance.findUnique.mockResolvedValue({ status: 'PRESENT' });
    await expect(svc.letIn('u-guard', 's-1', 'dh-1')).resolves.toEqual({
      id: 'dh-1',
      inToday: true,
      alreadyIn: true,
    });
    expect(prisma.domesticAttendance.upsert).not.toHaveBeenCalled();
    expect(push.send).not.toHaveBeenCalled();
  });

  it('a half day the resident marked stays a half day', async () => {
    const { prisma, push, svc } = setup();
    prisma.domesticHelp.findFirst.mockResolvedValue(SUNITA);
    prisma.domesticAttendance.findUnique.mockResolvedValue({ status: 'HALF_DAY' });
    await svc.letIn('u-guard', 's-1', 'dh-1');
    expect(prisma.domesticAttendance.upsert).not.toHaveBeenCalled();
    expect(push.send).not.toHaveBeenCalled();
  });

  it('a day the resident marked absent becomes present: they came', async () => {
    const { prisma, push, svc } = setup();
    prisma.domesticHelp.findFirst.mockResolvedValue(SUNITA);
    prisma.domesticAttendance.findUnique.mockResolvedValue({ status: 'ABSENT' });
    await svc.letIn('u-guard', 's-1', 'dh-1');
    expect(prisma.domesticAttendance.upsert).toHaveBeenCalled();
    expect(push.send).toHaveBeenCalled();
  });

  it('a helper of another society, not approved for the gate, or removed is not let in', async () => {
    const { prisma, push, svc } = setup();
    prisma.domesticHelp.findFirst.mockResolvedValue(null);
    await expect(svc.letIn('u-guard', 's-1', 'dh-9')).rejects.toMatchObject({
      response: { code: 'HELPER_NOT_ON_GATE_LIST' },
    });
    expect(prisma.domesticHelp.findFirst.mock.calls[0][0].where).toMatchObject({
      id: 'dh-9',
      isActive: true,
      gateAccess: true,
      resident: { flat: { societyId: 's-1' } },
    });
    expect(prisma.domesticAttendance.upsert).not.toHaveBeenCalled();
    expect(push.send).not.toHaveBeenCalled();
  });
});

describe('the routes', () => {
  it('the search is trimmed and kept short', async () => {
    const ok = plainToInstance(DailyHelpQueryDto, { search: '  B-204  ' });
    expect(await validate(ok)).toHaveLength(0);
    expect(ok.search).toBe('B-204');
    const long = plainToInstance(DailyHelpQueryDto, { search: 'x'.repeat(41) });
    expect(await validate(long)).not.toHaveLength(0);
  });

  it('both are for staff', () => {
    for (const method of ['getDailyHelp', 'letDailyHelpIn'] as const) {
      expect(Reflect.getMetadata(ROLES_KEY, StaffController.prototype[method])).toEqual([
        UserRole.STAFF,
      ]);
    }
    const params = Reflect.getMetadata(
      'design:paramtypes',
      StaffController.prototype,
      'getDailyHelp',
    );
    expect(params).toContain(DailyHelpQueryDto);
  });
});
