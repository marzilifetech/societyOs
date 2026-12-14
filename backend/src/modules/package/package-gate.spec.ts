import { ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { LogPackageDto, PackageListQueryDto } from './dto/package.dto';
import { PackageController } from './package.controller';
import { PackageService } from './package.service';

/**
 * Parcels at the gate (BRD §3.1.1): a guard logs one for a flat, lists what is
 * waiting, and hands it over.
 *
 * What would make these fail: a guard logging a parcel against a resident of
 * another society; one society's parcels listed in another; the status filter
 * ignored; a hand-over that does not stamp the time; a resident marking a
 * neighbour's parcel collected; a double tap re-collecting and re-notifying;
 * POST /packages back to an unvalidated inline body.
 */
describe('parcels at the gate', () => {
  const prisma = {
    resident: { findUnique: jest.fn() },
    package: {
      create: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };
  const gateway = { emitPackageArrived: jest.fn() };
  const push = { send: jest.fn() };
  let service: PackageService;

  const STAFF = { sub: 'guard-1', role: 'STAFF' };
  const RESIDENT = { sub: 'res-user-1', role: 'RESIDENT' };

  beforeEach(() => {
    jest.clearAllMocks();
    push.send.mockResolvedValue({ ok: true });
    service = new PackageService(prisma as any, gateway as any, push as any);
    prisma.package.findMany.mockResolvedValue([]);
    prisma.package.count.mockResolvedValue(0);
    prisma.package.update.mockImplementation(async ({ where, data }: any) => ({
      id: where.id,
      ...data,
      resident: { userId: 'res-user-1' },
    }));
  });

  describe('logging a parcel', () => {
    const dto = {
      residentId: 'r1',
      courierName: 'Amazon',
      trackingNumber: 'AMZ123',
      photoUrl: 'https://cdn.example/p.jpg',
    };

    it('logs it for a resident of the guard’s own society', async () => {
      prisma.resident.findUnique.mockResolvedValue({
        id: 'r1',
        userId: 'res-user-1',
        flat: { societyId: 'soc1' },
      });
      prisma.package.create.mockImplementation(async ({ data }: any) => ({
        id: 'p1',
        arrivedAt: new Date(),
        ...data,
      }));
      await service.logArrival('guard-1', 'soc1', dto);
      expect(prisma.package.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          residentId: 'r1',
          societyId: 'soc1',
          courierName: 'Amazon',
        }),
      });
    });

    it('refuses a resident of another society, and stores nothing', async () => {
      prisma.resident.findUnique.mockResolvedValue({
        id: 'r1',
        userId: 'res-user-1',
        flat: { societyId: 'soc-other' },
      });
      await expect(service.logArrival('guard-1', 'soc1', dto)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.package.create).not.toHaveBeenCalled();
    });
  });

  describe('the list', () => {
    it('reads only this society’s parcels', async () => {
      await service.findBySociety('soc1', 1, 20);
      expect(prisma.package.findMany.mock.calls[0][0].where).toEqual({ societyId: 'soc1' });
    });

    it.each(['PENDING', 'COLLECTED'] as const)('filters to %s when asked', async (status) => {
      await service.findBySociety('soc1', 1, 50, status);
      expect(prisma.package.findMany.mock.calls[0][0].where).toEqual({
        societyId: 'soc1',
        status,
      });
      expect(prisma.package.count.mock.calls[0][0].where).toEqual({ societyId: 'soc1', status });
    });
  });

  describe('handing over', () => {
    const pending = { id: 'p1', societyId: 'soc1', status: 'PENDING', residentId: 'r1' };

    it('by staff marks it COLLECTED and stamps the time', async () => {
      prisma.package.findUnique.mockResolvedValue({ ...pending, resident: { userId: 'x' } });
      await service.markCollected('p1', 'soc1', STAFF);
      expect(prisma.package.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'p1' },
          data: { status: 'COLLECTED', collectedAt: expect.any(Date) },
        }),
      );
    });

    it('refuses another society’s parcel and leaves it alone', async () => {
      prisma.package.findUnique.mockResolvedValue({
        ...pending,
        societyId: 'soc-other',
        resident: { userId: 'x' },
      });
      await expect(service.markCollected('p1', 'soc1', STAFF)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.package.update).not.toHaveBeenCalled();
    });

    it('lets a resident collect their own parcel', async () => {
      prisma.package.findUnique.mockResolvedValue({
        ...pending,
        resident: { userId: 'res-user-1' },
      });
      await service.markCollected('p1', 'soc1', RESIDENT);
      expect(prisma.package.update).toHaveBeenCalled();
    });

    it('does not let a resident mark a neighbour’s parcel collected', async () => {
      prisma.package.findUnique.mockResolvedValue({
        ...pending,
        resident: { userId: 'someone-else' },
      });
      await expect(service.markCollected('p1', 'soc1', RESIDENT)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.package.update).not.toHaveBeenCalled();
    });

    it('a second tap on a collected parcel changes nothing and sends no second push', async () => {
      const at = new Date('2026-12-14T05:00:00Z');
      prisma.package.findUnique.mockResolvedValue({
        ...pending,
        status: 'COLLECTED',
        collectedAt: at,
        resident: { userId: 'res-user-1' },
      });
      const out = await service.markCollected('p1', 'soc1', STAFF);
      expect(out).toMatchObject({ id: 'p1', status: 'COLLECTED', collectedAt: at });
      expect(prisma.package.update).not.toHaveBeenCalled();
      expect(push.send).not.toHaveBeenCalled();
    });
  });
});

describe('LogPackageDto', () => {
  const good = {
    residentId: 'r1',
    courierName: 'Amazon',
    photoUrl: 'https://cdn.example/p.jpg',
  };
  const fieldsWithErrors = async (body: object) =>
    (await validate(plainToInstance(LogPackageDto, body))).map((e) => e.property).sort();

  it('accepts a parcel with flat, courier and photo', async () => {
    expect(await fieldsWithErrors(good)).toEqual([]);
    expect(await fieldsWithErrors({ ...good, trackingNumber: 'AMZ123' })).toEqual([]);
  });

  it.each([
    ['no courier', { ...good, courierName: undefined }, ['courierName']],
    ['a blank courier', { ...good, courierName: '' }, ['courierName']],
    ['no photo', { ...good, photoUrl: undefined }, ['photoUrl']],
    ['a photo that is not a link', { ...good, photoUrl: 'p.jpg' }, ['photoUrl']],
    ['a courier name of 81 characters', { ...good, courierName: 'x'.repeat(81) }, ['courierName']],
    [
      'a tracking number of 65 characters',
      { ...good, trackingNumber: '9'.repeat(65) },
      ['trackingNumber'],
    ],
    ['no resident', { ...good, residentId: undefined }, ['residentId']],
  ])('refuses %s', async (_label, body, fields) => {
    expect(await fieldsWithErrors(body)).toEqual(fields);
  });
});

describe('PackageListQueryDto', () => {
  const errorsFor = async (q: object) =>
    (await validate(plainToInstance(PackageListQueryDto, q))).map((e) => e.property);

  it('takes the page, limit and status the apps send', async () => {
    expect(await errorsFor({ page: '2', limit: '100', status: 'PENDING' })).toEqual([]);
    expect(await errorsFor({})).toEqual([]);
  });

  it.each([
    [{ status: 'LOST' }, 'status'],
    [{ limit: '500' }, 'limit'],
    [{ page: '0' }, 'page'],
  ])('refuses %p', async (q, field) => {
    expect(await errorsFor(q)).toEqual([field]);
  });
});

describe('PackageController', () => {
  const paramTypes = (method: string) =>
    Reflect.getMetadata('design:paramtypes', PackageController.prototype, method) as unknown[];

  it('POST /packages validates its body with LogPackageDto', () => {
    expect(paramTypes('logArrival')).toContain(LogPackageDto);
  });

  it('GET /packages validates its query with PackageListQueryDto', () => {
    expect(paramTypes('bySociety')).toContain(PackageListQueryDto);
  });
});
