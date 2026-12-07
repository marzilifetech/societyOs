import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { LaundryBookingStatus, UserRole } from '@prisma/client';

import { LaundryService } from './laundry.service';
import { PushService } from '../../common/notification/push.service';
import { RESIDENT_BRIEF } from '../../common/prisma-selects';
import { S3Service } from '../../common/storage/s3.service';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Smoke + tenancy tests. The cross-tenant guards are critical — admin/staff
 * endpoints take an `:id` from the URL with no implicit society filter, so
 * `requireOwnedById` must reject foreign-society reads.
 */
describe('LaundryService — cross-tenant guard', () => {
  let service: LaundryService;
  const mockPrisma = {
    laundryBooking: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
      count: jest.fn(),
    },
    resident: { findUnique: jest.fn().mockResolvedValue(null) },
  } as any;

  const mockS3 = {
    getPresignedUploadUrl: jest
      .fn()
      .mockResolvedValue({ uploadUrl: 'u', key: 'k', publicUrl: 'p' }),
  } as any;

  const mockPush = {
    send: jest.fn().mockResolvedValue({ ok: true }),
    sendToSociety: jest.fn().mockResolvedValue({ sent: 0, failed: 0, cleaned: 0 }),
  };

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        LaundryService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: S3Service, useValue: mockS3 },
        { provide: PushService, useValue: mockPush },
      ],
    }).compile();
    service = moduleRef.get(LaundryService);
    jest.clearAllMocks();
  });

  describe('getBookingById', () => {
    it('returns the booking when society matches', async () => {
      const booking = { id: 'b1', societyId: 'soc-1', status: LaundryBookingStatus.SCHEDULED };
      mockPrisma.laundryBooking.findUnique.mockResolvedValue(booking);
      const result = await service.getBookingById('b1', 'soc-1');
      expect(result).toBe(booking);
    });

    it('throws ForbiddenException with CROSS_TENANT_ACCESS when society differs', async () => {
      mockPrisma.laundryBooking.findUnique.mockResolvedValue({
        id: 'b1',
        societyId: 'soc-other',
      });
      await expect(service.getBookingById('b1', 'soc-1')).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'CROSS_TENANT_ACCESS' }),
      });
      await expect(service.getBookingById('b1', 'soc-1')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('throws NotFoundException when booking missing', async () => {
      mockPrisma.laundryBooking.findUnique.mockResolvedValue(null);
      await expect(service.getBookingById('missing', 'soc-1')).rejects.toThrow(NotFoundException);
    });

    /*
     * Staff open a booking to collect it, so they see who it belongs to —
     * but only a name, phone and flat. It used to send the whole User and
     * Resident rows: PAN, Aadhaar and ID-proof URLs, date of birth, wallet
     * balance, emergency contact.
     */
    it('shows the resident by name, phone and flat only', async () => {
      mockPrisma.laundryBooking.findUnique.mockResolvedValue({ id: 'b1', societyId: 'soc-1' });
      await service.getBookingById('b1', 'soc-1');

      const args = mockPrisma.laundryBooking.findUnique.mock.calls[0][0];
      expect(args.include.resident).toEqual(RESIDENT_BRIEF);
      expect(JSON.stringify(args)).not.toContain('"user":true');
    });

    it('opens a resident’s own booking for them', async () => {
      const booking = { id: 'b1', societyId: 'soc-1', resident: { userId: 'u-1' } };
      mockPrisma.laundryBooking.findUnique.mockResolvedValue(booking);
      await expect(
        service.getBookingById('b1', 'soc-1', { userId: 'u-1', role: UserRole.RESIDENT }),
      ).resolves.toBe(booking);
    });

    it('does not open a neighbour’s booking for a resident', async () => {
      mockPrisma.laundryBooking.findUnique.mockResolvedValue({
        id: 'b1',
        societyId: 'soc-1',
        resident: { userId: 'u-neighbour' },
      });
      await expect(
        service.getBookingById('b1', 'soc-1', { userId: 'u-1', role: UserRole.RESIDENT }),
      ).rejects.toThrow(NotFoundException);
    });

    it('opens any booking in the society for staff', async () => {
      const booking = { id: 'b1', societyId: 'soc-1', resident: { userId: 'u-neighbour' } };
      mockPrisma.laundryBooking.findUnique.mockResolvedValue(booking);
      await expect(
        service.getBookingById('b1', 'soc-1', { userId: 'u-staff', role: UserRole.STAFF }),
      ).resolves.toBe(booking);
    });
  });

  describe('markPickedUp', () => {
    it('updates when society matches', async () => {
      mockPrisma.laundryBooking.findUnique.mockResolvedValue({ id: 'b1', societyId: 'soc-1' });
      mockPrisma.laundryBooking.update.mockResolvedValue({ id: 'b1', status: 'PICKED_UP' });
      const result = await service.markPickedUp('b1', 'soc-1');
      expect(result).toMatchObject({ status: 'PICKED_UP' });
    });

    it('blocks cross-tenant pickup', async () => {
      mockPrisma.laundryBooking.findUnique.mockResolvedValue({ id: 'b1', societyId: 'soc-other' });
      await expect(service.markPickedUp('b1', 'soc-1')).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.laundryBooking.update).not.toHaveBeenCalled();
    });

    it('fires a LAUNDRY_PICKED_UP push to the booking resident', async () => {
      mockPrisma.laundryBooking.findUnique.mockResolvedValue({ id: 'b1', societyId: 'soc-1' });
      mockPrisma.laundryBooking.update.mockResolvedValue({
        id: 'b1',
        residentId: 'r1',
        status: 'PICKED_UP',
      });
      mockPrisma.resident.findUnique.mockResolvedValue({ userId: 'u1' });

      await service.markPickedUp('b1', 'soc-1');
      await new Promise((r) => setImmediate(r));

      expect(mockPush.send).toHaveBeenCalledWith(
        'u1',
        expect.objectContaining({ category: 'daily_help' }),
        expect.objectContaining({ type: 'LAUNDRY_PICKED_UP' }),
      );
    });
  });

  describe('getPhotoUploadUrl', () => {
    it('refuses to mint URL for foreign-society booking', async () => {
      mockPrisma.laundryBooking.findUnique.mockResolvedValue({ id: 'b1', societyId: 'soc-other' });
      await expect(service.getPhotoUploadUrl('b1', 'soc-1')).rejects.toThrow(ForbiddenException);
      expect(mockS3.getPresignedUploadUrl).not.toHaveBeenCalled();
    });

    it('mints URL when society matches', async () => {
      mockPrisma.laundryBooking.findUnique.mockResolvedValue({ id: 'b1', societyId: 'soc-1' });
      const result = await service.getPhotoUploadUrl('b1', 'soc-1', 'image/jpeg');
      expect(result).toMatchObject({ key: 'k' });
      expect(mockS3.getPresignedUploadUrl).toHaveBeenCalledWith('laundry/b1', 'image/jpeg');
    });
  });

  describe('updateStatus', () => {
    it('blocks cross-tenant status update', async () => {
      mockPrisma.laundryBooking.findUnique.mockResolvedValue({ id: 'b1', societyId: 'soc-other' });
      await expect(
        service.updateStatus('b1', 'soc-1', LaundryBookingStatus.DELIVERED),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  /**
   * Booking a slot. What would make these fail: offering or accepting a time
   * that has already passed today, or a slot someone else holds — the slot
   * list hid a taken slot but a booking for it went straight through.
   */
  describe('slots and booking', () => {
    // Monday 7 Dec 2026, 12:30 pm in India.
    const NOW = new Date('2026-12-07T07:00:00.000Z');
    beforeEach(() => {
      jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
      mockPrisma.resident.findUnique.mockResolvedValue({
        id: 'r1',
        user: { societyId: 'soc-1' },
      });
      mockPrisma.laundryBooking.findMany.mockResolvedValue([]);
      mockPrisma.laundryBooking.findFirst = jest.fn().mockResolvedValue(null);
      mockPrisma.laundryBooking.create.mockImplementation(async ({ data }: any) => ({
        id: 'b9',
        ...data,
      }));
    });
    afterEach(() => jest.useRealTimers());

    it("offers only today's slots that are still to come", async () => {
      await expect(service.getSlots('soc-1', '2026-12-07')).resolves.toEqual(['14:00', '16:00']);
      await expect(service.getSlots('soc-1', '2026-12-08')).resolves.toEqual([
        '09:00',
        '11:00',
        '14:00',
        '16:00',
      ]);
    });

    it('offers no slots on a day that has passed', async () => {
      await expect(service.getSlots('soc-1', '2026-12-06')).resolves.toEqual([]);
    });

    it('books a free slot that is still to come', async () => {
      const booked = await service.createBooking('u1', 'soc-1', {
        date: '2026-12-07',
        timeSlot: '14:00',
        type: 'WASH_AND_FOLD',
      });
      expect(booked).toMatchObject({ date: '2026-12-07', timeSlot: '14:00' });
    });

    it('refuses a time that has passed', async () => {
      await expect(
        service.createBooking('u1', 'soc-1', {
          date: '2026-12-07',
          timeSlot: '09:00',
          type: 'WASH_AND_FOLD',
        }),
      ).rejects.toMatchObject({ response: { code: 'SLOT_PASSED' } });
      expect(mockPrisma.laundryBooking.create).not.toHaveBeenCalled();
    });

    it('refuses a time that is not one of the slots', async () => {
      await expect(
        service.createBooking('u1', 'soc-1', {
          date: '2026-12-08',
          timeSlot: '03:00',
          type: 'WASH_AND_FOLD',
        }),
      ).rejects.toMatchObject({ response: { code: 'SLOT_INVALID' } });
      expect(mockPrisma.laundryBooking.create).not.toHaveBeenCalled();
    });

    it('refuses a slot someone in the society already holds', async () => {
      mockPrisma.laundryBooking.findFirst.mockResolvedValue({ id: 'b1' });
      await expect(
        service.createBooking('u1', 'soc-1', {
          date: '2026-12-08',
          timeSlot: '11:00',
          type: 'WASH_AND_FOLD',
        }),
      ).rejects.toThrow(ConflictException);
      expect(mockPrisma.laundryBooking.findFirst).toHaveBeenCalledWith({
        where: {
          societyId: 'soc-1',
          scheduledAt: new Date('2026-12-08T05:30:00.000Z'),
          status: { not: LaundryBookingStatus.CANCELLED },
        },
        select: { id: true },
      });
      expect(mockPrisma.laundryBooking.create).not.toHaveBeenCalled();
    });
  });
});

describe('laundry booking helpers', () => {
  const { laundryTypeOf, istInstant, istParts } = require('./laundry.service');

  it("maps the resident app's service names", () => {
    expect(laundryTypeOf('WASH_AND_DRY')).toBe('WASH_AND_FOLD');
    expect(laundryTypeOf('Dry')).toBe('DRY_CLEAN');
    expect(laundryTypeOf('IRON')).toBe('IRON_ONLY');
    expect(laundryTypeOf('WASH_AND_IRON')).toBe('WASH_AND_IRON');
    expect(() => laundryTypeOf('BLEACH')).toThrow();
  });

  it('reads slots in IST, not server time', () => {
    const at = istInstant('2026-10-12', '09:00');
    expect(at.toISOString()).toBe('2026-10-12T03:30:00.000Z');
    expect(istParts(at)).toEqual({ date: '2026-10-12', time: '09:00' });
  });
});
