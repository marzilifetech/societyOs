import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';

import { findResidentByUserId, requireResidentByUserId } from '../../common/utils/resident-context';
import { PrismaService } from '../../prisma/prisma.service';

type EventWithCounts = {
  date: Date;
  category: string | null;
  _count: { registrations: number };
  registrations?: { waitlisted: boolean }[];
};

/** The fields the apps read on an event, list or detail. */
function presentEvent<T extends EventWithCounts>(event: T, viewerIsResident: boolean) {
  const mine = event.registrations?.[0];
  return {
    ...event,
    category: event.category ?? 'OTHER',
    eventDate: event.date,
    // In IST: the server runs in UTC, so a 6:30 pm event read "01:00 pm".
    eventTime: event.date.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    }),
    registrationCount: event._count.registrations,
    myRegistration:
      viewerIsResident && mine ? { status: mine.waitlisted ? 'WAITLISTED' : 'REGISTERED' } : null,
  };
}

/**
 * Society events, run by the society's admin.
 *
 * Residents are sent no push about them: since Dec 2026 the resident app shows
 * Marzi's own events only, so a "New event" or "Event cancelled" push would
 * open a screen residents no longer have. Admin-web still lists, edits and
 * cancels them.
 */
@Injectable()
export class EventService {
  constructor(private prisma: PrismaService) {}

  async getEvents(societyId: string, userId?: string) {
    const resident = userId ? await findResidentByUserId(this.prisma, userId) : null;
    const events = await this.prisma.event.findMany({
      where: { societyId, status: 'PUBLISHED' },
      include: {
        // Confirmed seats only — the waitlist read as "12 / 10 registered".
        _count: { select: { registrations: { where: { waitlisted: false } } } },
        registrations: resident
          ? {
              where: { residentId: resident.id },
              take: 1,
            }
          : false,
      },
      orderBy: { date: 'asc' },
    });

    return events.map((event) => presentEvent(event, !!resident));
  }

  /**
   * One event of the caller's society, shaped like a list row. It used to be
   * the raw row — no `eventTime`, `registrationCount` or `myRegistration` —
   * so the detail screen showed "Invalid Date" and offered "Register" to
   * people already registered (who then got a 409).
   */
  async getEventForViewer(id: string, societyId: string, userId?: string) {
    const resident = userId ? await findResidentByUserId(this.prisma, userId) : null;
    const event = await this.prisma.event.findFirst({
      where: { id, societyId },
      include: {
        // Confirmed seats only — the waitlist read as "12 / 10 registered".
        _count: { select: { registrations: { where: { waitlisted: false } } } },
        registrations: resident ? { where: { residentId: resident.id }, take: 1 } : false,
      },
    });
    if (!event) throw new NotFoundException('Event not found');
    return presentEvent(event, !!resident);
  }

  async getEvent(id: string) {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: { _count: { select: { registrations: true } } },
    });
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }

  async register(eventId: string, userId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const event = await this.getEvent(eventId);
    const registrationCount = await this.prisma.eventRegistration.count({ where: { eventId } });
    const waitlisted = event.capacity != null && registrationCount >= event.capacity;

    try {
      return await this.prisma.eventRegistration.create({
        data: { eventId, residentId: resident.id, waitlisted },
      });
    } catch {
      throw new ConflictException('Already registered');
    }
  }

  async cancelRegistration(eventId: string, userId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const deleted = await this.prisma.eventRegistration.delete({
      where: { eventId_residentId: { eventId, residentId: resident.id } },
    });

    // Auto-promote first waitlisted person when a confirmed spot opens up
    if (!deleted.waitlisted) {
      const nextInLine = await this.prisma.eventRegistration.findFirst({
        where: { eventId, waitlisted: true },
        orderBy: { registeredAt: 'asc' },
      });
      if (nextInLine) {
        await this.prisma.eventRegistration.update({
          where: { id: nextInLine.id },
          data: { waitlisted: false },
        });
      }
    }

    return deleted;
  }

  async create(societyId: string, data: any) {
    return this.prisma.event.create({
      data: {
        societyId,
        title: data.title,
        description: data.description,
        category: data.category,
        date: new Date(data.date),
        venue: data.venue ?? 'Community Hall',
        capacity: data.capacity,
        imageUrl: data.imageUrl,
        status: 'PUBLISHED',
      },
    });
  }

  /**
   * One event of the caller's society. The admin actions found it by id
   * alone, and the tenant extension does not scope findUnique or update by
   * id, so another society's event could be cancelled, edited or deleted.
   */
  private async eventInSociety(id: string, societyId: string) {
    const event = await this.prisma.event.findFirst({ where: { id, societyId } });
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }

  async cancelEvent(id: string, societyId: string) {
    await this.eventInSociety(id, societyId);
    return this.prisma.event.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });
  }

  async update(id: string, data: any, societyId: string) {
    await this.eventInSociety(id, societyId);
    return this.prisma.event.update({
      where: { id },
      data: {
        title: data.title,
        description: data.description,
        category: data.category,
        ...(data.date ? { date: new Date(data.date) } : {}),
        venue: data.venue,
        capacity: data.capacity,
      },
    });
  }

  async remove(id: string, societyId: string) {
    await this.eventInSociety(id, societyId);
    await this.prisma.eventRegistration.deleteMany({ where: { eventId: id } });
    await this.prisma.eventFeedback.deleteMany({ where: { eventId: id } });
    return this.prisma.event.delete({ where: { id } });
  }

  async submitFeedback(eventId: string, userId: string, rating: number, comment?: string) {
    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundException('Event not found');
    const resident = await requireResidentByUserId(this.prisma, userId);
    const existing = await this.prisma.eventFeedback.findFirst({
      where: { eventId, residentId: resident.id },
    });
    if (existing) {
      return this.prisma.eventFeedback.update({
        where: { id: existing.id },
        data: { rating, comment },
      });
    }
    return this.prisma.eventFeedback.create({
      data: { eventId, residentId: resident.id, rating, comment },
    });
  }
}
