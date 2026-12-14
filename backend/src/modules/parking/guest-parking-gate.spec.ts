import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';

import { ParkingService } from './parking.service';

/**
 * Guest parking at the gate (BRD §3.1.1): a guard logs a visitor's car in and
 * out. What would make these fail: "KA 01 AB 1234" and "KA01AB1234" stored as
 * two cars, so the same car is logged in twice and holds two bays; a blank
 * plate accepted; another society's cars listed, or let out, by this guard.
 */
describe('guest parking at the gate', () => {
  const prisma = {
    guestParkingLog: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    parkingSlot: { findFirst: jest.fn(), update: jest.fn() },
  };
  let service: ParkingService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ParkingService(prisma as any);
    prisma.guestParkingLog.findFirst.mockResolvedValue(null);
    prisma.guestParkingLog.findMany.mockResolvedValue([]);
    prisma.parkingSlot.findFirst.mockResolvedValue(null);
    prisma.guestParkingLog.create.mockImplementation(async ({ data }: any) => ({
      id: 'g1',
      entryAt: new Date(),
      slot: null,
      ...data,
    }));
  });

  it.each(['ka 01 ab 1234', 'KA-01-AB-1234', ' KA01AB1234 '])(
    'stores %p as KA01AB1234 and checks that plate for a car already inside',
    async (typed) => {
      await service.logGuestParking('soc1', 'guard-1', { vehiclePlate: typed });
      expect(prisma.guestParkingLog.findFirst).toHaveBeenCalledWith({
        where: { societyId: 'soc1', vehiclePlate: 'KA01AB1234', exitAt: null },
      });
      expect(prisma.guestParkingLog.create.mock.calls[0][0].data.vehiclePlate).toBe('KA01AB1234');
    },
  );

  it('the same car typed with spaces, already inside, is refused', async () => {
    prisma.guestParkingLog.findFirst.mockResolvedValue({ id: 'g0', vehiclePlate: 'KA01AB1234' });
    await expect(
      service.logGuestParking('soc1', 'guard-1', { vehiclePlate: 'KA 01 AB 1234' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.guestParkingLog.create).not.toHaveBeenCalled();
  });

  it('a plate of only spaces and dashes is refused', async () => {
    await expect(
      service.logGuestParking('soc1', 'guard-1', { vehiclePlate: ' - - ' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.guestParkingLog.create).not.toHaveBeenCalled();
  });

  it('lists only this society’s cars still inside', async () => {
    await service.listGuestParking('soc1', true);
    expect(prisma.guestParkingLog.findMany.mock.calls[0][0].where).toEqual({
      societyId: 'soc1',
      exitAt: null,
    });
  });

  it('will not let out another society’s car', async () => {
    prisma.guestParkingLog.findFirst.mockResolvedValue(null);
    await expect(service.exitGuestParking('soc1', 'g-other')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.guestParkingLog.findFirst).toHaveBeenCalledWith({
      where: { id: 'g-other', societyId: 'soc1' },
    });
    expect(prisma.guestParkingLog.update).not.toHaveBeenCalled();
  });
});
