import {
  BadRequestException,
  ConflictException,
  Injectable,
  ForbiddenException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { LaundryBookingStatus, LaundryType, UserRole } from '@prisma/client';

import { PushService } from '../../common/notification/push.service';
import { RESIDENT_BRIEF } from '../../common/prisma-selects';
import { S3Service } from '../../common/storage/s3.service';
import { requireOwnedById } from '../../common/tenancy/require-owned.util';
import { requireResidentByUserId } from '../../common/utils/resident-context';
import { PrismaService } from '../../prisma/prisma.service';

const SLOTS = ['09:00', '11:00', '14:00', '16:00'];
/** What a staff or admin list shows of a resident: name and flat, nothing else. */
const RESIDENT_SUMMARY = {
  user: { select: { name: true } },
  flat: { select: { block: true, number: true } },
} as const;
const IST_OFFSET_MS = 330 * 60 * 1000;

/** The resident app's service names → LaundryType. */
const TYPE_ALIASES: Record<string, LaundryType> = {
  WASH: LaundryType.WASH_AND_FOLD,
  WASH_AND_DRY: LaundryType.WASH_AND_FOLD,
  DRY: LaundryType.DRY_CLEAN,
  IRON: LaundryType.IRON_ONLY,
};

export function laundryTypeOf(input: string): LaundryType {
  const key = input
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]+/g, '_');
  if ((Object.values(LaundryType) as string[]).includes(key)) return key as LaundryType;
  const aliased = TYPE_ALIASES[key];
  if (!aliased)
    throw new BadRequestException({
      code: 'LAUNDRY_TYPE_INVALID',
      message: 'Pick a laundry service.',
    });
  return aliased;
}

/** YYYY-MM-DD + HH:MM in India → the instant. */
export function istInstant(date: string, time: string): Date {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h, mi) - IST_OFFSET_MS);
}

/** An instant as India's calendar date and HH:MM. */
export function istParts(at: Date): { date: string; time: string } {
  const iso = new Date(at.getTime() + IST_OFFSET_MS).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

@Injectable()
export class LaundryService {
  private readonly logger = new Logger(LaundryService.name);
  constructor(
    private prisma: PrismaService,
    private s3: S3Service,
    private push: PushService,
  ) {}

  private notifyResident(
    booking: { id: string; residentId: string; status: string },
    type: string,
    body: string,
  ): void {
    void this.prisma.resident
      .findUnique({ where: { id: booking.residentId }, select: { userId: true } })
      .then((resident) => {
        const userId = resident?.userId;
        if (!userId) return;
        return this.push.send(
          userId,
          {
            title: 'Laundry update',
            body,
            category: 'daily_help',
            collapseKey: `laundry:${booking.id}`,
          },
          { type, entityId: booking.id, bookingId: booking.id, status: String(booking.status) },
        );
      })
      .catch((e) =>
        this.logger.warn(`laundry push failed id=${booking.id}: ${(e as Error).message}`),
      );
  }

  /**
   * One booking. Staff and admins open any booking in the society, and see
   * its resident by name, phone and flat only; a resident opens only their
   * own — a neighbour's is "not found", so ids cannot be probed.
   */
  async getBookingById(id: string, societyId: string, viewer?: { userId: string; role: string }) {
    const booking = await requireOwnedById(
      () =>
        this.prisma.laundryBooking.findUnique({
          where: { id },
          include: { resident: RESIDENT_BRIEF },
        }),
      societyId,
      'Booking',
    );
    if (viewer?.role === UserRole.RESIDENT && booking.resident?.userId !== viewer.userId) {
      throw new NotFoundException('Booking not found');
    }
    return booking;
  }

  /**
   * Mark a booking picked up.
   *
   * `dto` used to not exist: the endpoint declared no `@Body()`, so the pickup
   * photo and the garment count the staff app sends were accepted by HTTP and
   * silently discarded — the staff member photographed the load and counted
   * the garments, and none of it was stored. It also never stamped
   * `pickedUpAt`, so "when was this collected" was unanswerable.
   */
  async markPickedUp(
    id: string,
    societyId: string,
    dto?: { photoUrl?: string; garmentCount?: number },
  ) {
    await requireOwnedById(
      () => this.prisma.laundryBooking.findUnique({ where: { id } }),
      societyId,
      'Booking',
    );
    const updated = await this.prisma.laundryBooking.update({
      where: { id },
      data: {
        status: LaundryBookingStatus.PICKED_UP,
        pickedUpAt: new Date(),
        ...(dto?.photoUrl ? { pickupPhotoUrl: dto.photoUrl } : {}),
        // The count at pickup is the authoritative one — it is what was
        // physically collected, versus what the resident estimated when booking.
        ...(Number.isFinite(dto?.garmentCount) && (dto!.garmentCount as number) > 0
          ? { itemCount: Math.round(dto!.garmentCount as number) }
          : {}),
      },
    });
    this.notifyResident(updated, 'LAUNDRY_PICKED_UP', 'Your laundry has been picked up.');
    return updated;
  }

  async getPhotoUploadUrl(id: string, societyId: string, contentType?: string) {
    // Verify the booking belongs to the caller's society before minting an
    // upload URL — otherwise any staff could upload photos against any
    // tenant's booking id.
    await requireOwnedById(
      () => this.prisma.laundryBooking.findUnique({ where: { id } }),
      societyId,
      'Booking',
    );
    return this.s3.getPresignedUploadUrl(`laundry/${id}`, contentType);
  }

  /** Free slots on an IST calendar day (the server runs in UTC). */
  async getSlots(societyId: string, date: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) {
      throw new BadRequestException({ code: 'DATE_REQUIRED', message: 'Pick a date.' });
    }
    const start = istInstant(date, '00:00');
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000 - 1);

    const bookings = await this.prisma.laundryBooking.findMany({
      where: {
        societyId,
        scheduledAt: { gte: start, lte: end },
        status: { not: LaundryBookingStatus.CANCELLED },
      },
      select: { scheduledAt: true },
    });

    const bookedTimes = new Set(bookings.map((b) => istParts(b.scheduledAt).time));
    const now = Date.now();

    // A slot whose time has passed is not offered — today's morning slots
    // were, and booking one went through.
    return SLOTS.filter((s) => !bookedTimes.has(s) && istInstant(date, s).getTime() > now);
  }

  async createBooking(
    userId: string,
    societyId: string,
    dto: {
      scheduledAt?: string;
      date?: string;
      timeSlot?: string;
      type: string;
      itemCount?: number;
      notes?: string;
    },
  ) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const scheduledAt = dto.scheduledAt
      ? new Date(dto.scheduledAt)
      : dto.date && dto.timeSlot
        ? istInstant(dto.date, dto.timeSlot)
        : null;
    if (!scheduledAt) {
      throw new BadRequestException({
        code: 'SLOT_REQUIRED',
        message: 'Pick a date and a time slot.',
      });
    }
    if (!dto.scheduledAt && !SLOTS.includes(dto.timeSlot as string)) {
      throw new BadRequestException({
        code: 'SLOT_INVALID',
        message: 'Pick one of the laundry slots.',
      });
    }
    if (scheduledAt.getTime() <= Date.now()) {
      throw new BadRequestException({
        code: 'SLOT_PASSED',
        message: 'That time has passed. Pick a later slot.',
      });
    }
    // The slot list hides a taken slot, but a booking for one went straight
    // through. Not atomic — two residents in the same instant can still both
    // get it — but no longer open to anyone with a stale list.
    const taken = await this.prisma.laundryBooking.findFirst({
      where: { societyId, scheduledAt, status: { not: LaundryBookingStatus.CANCELLED } },
      select: { id: true },
    });
    if (taken) {
      throw new ConflictException({
        code: 'SLOT_TAKEN',
        message: 'That slot was just booked. Pick another time.',
      });
    }
    const created = await this.prisma.laundryBooking.create({
      data: {
        societyId,
        residentId: resident.id,
        scheduledAt,
        type: laundryTypeOf(dto.type),
        itemCount: dto.itemCount ?? 1,
        notes: dto.notes,
      },
    });
    return withAppFields(created);
  }

  async getMyBookings(userId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const rows = await this.prisma.laundryBooking.findMany({
      where: { residentId: resident.id },
      orderBy: { scheduledAt: 'desc' },
    });
    return rows.map(withAppFields);
  }

  async cancelBooking(userId: string, id: string, societyId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const booking = await requireOwnedById(
      () => this.prisma.laundryBooking.findUnique({ where: { id } }),
      societyId,
      'Booking',
    );
    if (booking.residentId !== resident.id) throw new ForbiddenException();
    if (booking.status !== LaundryBookingStatus.SCHEDULED) {
      throw new ForbiddenException('Only SCHEDULED bookings can be cancelled');
    }
    return this.prisma.laundryBooking.update({
      where: { id },
      data: { status: LaundryBookingStatus.CANCELLED },
    });
  }

  /**
   * The admin list: each booking with the IST `date` / `timeSlot` the resident
   * list already carries (the console showed "Invalid Date" and a blank slot
   * without them), and only the resident's name and flat.
   */
  async getAll(societyId: string, status?: LaundryBookingStatus) {
    const rows = await this.prisma.laundryBooking.findMany({
      where: { societyId, ...(status ? { status } : {}) },
      include: { resident: { select: RESIDENT_SUMMARY } },
      orderBy: { scheduledAt: 'desc' },
    });
    return rows.map(withAppFields);
  }

  /**
   * Staff → Laundry pickups: this society's bookings in one status, to pick
   * up by default. Bookings to collect come soonest first; the rest most
   * recent first. Only the resident's name and flat, as for the admin list.
   */
  async getForStaff(
    societyId: string,
    status: LaundryBookingStatus = LaundryBookingStatus.SCHEDULED,
  ) {
    const rows = await this.prisma.laundryBooking.findMany({
      where: { societyId, status },
      include: { resident: { select: RESIDENT_SUMMARY } },
      orderBy: { scheduledAt: status === LaundryBookingStatus.SCHEDULED ? 'asc' : 'desc' },
      take: 100,
    });
    return rows.map(withAppFields);
  }

  async updateStatus(id: string, societyId: string, status: LaundryBookingStatus) {
    await requireOwnedById(
      () => this.prisma.laundryBooking.findUnique({ where: { id } }),
      societyId,
      'Booking',
    );
    const updated = await this.prisma.laundryBooking.update({
      where: { id },
      data: { status },
    });
    const bodyByStatus: Record<string, { type: string; body: string }> = {
      [LaundryBookingStatus.READY]: { type: 'LAUNDRY_READY', body: 'Your laundry is ready.' },
      [LaundryBookingStatus.PICKED_UP]: {
        type: 'LAUNDRY_PICKED_UP',
        body: 'Your laundry has been picked up.',
      },
      [LaundryBookingStatus.CANCELLED]: {
        type: 'LAUNDRY_CANCELLED',
        body: 'Your laundry booking has been cancelled.',
      },
    };
    const mapped = bodyByStatus[status];
    if (mapped) this.notifyResident(updated, mapped.type, mapped.body);
    return updated;
  }
}

/** `date` and `timeSlot` (IST) are what the resident app shows. */
function withAppFields<T extends { scheduledAt: Date }>(booking: T) {
  const { date, time } = istParts(booking.scheduledAt);
  return { ...booking, date, timeSlot: time };
}
