import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  GoneException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { BroadcastDto, UpdateNoticeDto } from './dto/notice.dto';
import { PushService } from '../../common/notification/push.service';
import { WhatsAppService } from '../../common/notification/whatsapp.service';
import { RealtimeGateway } from '../../common/realtime/realtime.gateway';
import { requireOwnedById } from '../../common/tenancy/require-owned.util';
import { requireResidentByUserId } from '../../common/utils/resident-context';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Notices a member may see: not expired, already published, and not one of
 * the PUSH_SCHEDULED rows an earlier build saved for "scheduled" admin
 * pushes. Those were never meant for the board and are now hidden.
 * (`category: { not }` alone would also drop rows with no category.)
 */
const SCHEDULED_PUSH_CATEGORY = 'PUSH_SCHEDULED';

/**
 * Who hears a society notice. Residents who are also society admins have
 * role ADMIN/BUILDING_ADMIN, so a bare 'RESIDENT' filter skipped them.
 */
const NOTICE_AUDIENCE = ['RESIDENT', 'ADMIN', 'BUILDING_ADMIN'];
/** Emergency broadcasts also reach staff: the guards are the first responders. */
const BROADCAST_AUDIENCE = [...NOTICE_AUDIENCE, 'STAFF'];
function visibleNoticeWhere(now = new Date()): Prisma.NoticeWhereInput {
  return {
    AND: [
      { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      { OR: [{ publishedAt: null }, { publishedAt: { lte: now } }] },
      { OR: [{ category: null }, { category: { not: SCHEDULED_PUSH_CATEGORY } }] },
    ],
  };
}

/**
 * Who posted a notice — the name only (never their phone or account data).
 * Null for notices from before the author was recorded; the apps show
 * "Society office" then.
 */
const AUTHOR = { createdBy: { select: { name: true } } } as const;

@Injectable()
export class NoticeService {
  constructor(
    private prisma: PrismaService,
    private realtime: RealtimeGateway,
    private push: PushService,
    private whatsapp: WhatsAppService,
  ) {}

  async getNotices(societyId: string, opts?: { onlyPinned?: boolean; limit?: number }) {
    return this.prisma.notice.findMany({
      where: {
        societyId,
        ...visibleNoticeWhere(),
        ...(opts?.onlyPinned ? { isPinned: true } : {}),
      },
      orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
      include: AUTHOR,
      ...(opts?.limit ? { take: opts.limit } : {}),
    });
  }

  /** One notice, with the same visibility rules as getNotices (own society, not expired). */
  async getNotice(id: string, societyId: string) {
    const notice = await this.prisma.notice.findFirst({
      where: {
        id,
        societyId,
        ...visibleNoticeWhere(),
      },
      include: AUTHOR,
    });
    if (!notice) throw new NotFoundException('Notice not found');
    return notice;
  }

  async createNotice(societyId: string, data: any, authorId?: string) {
    const { category, ...rest } = data;

    const notice = await this.prisma.notice.create({
      data: { societyId, category, ...rest, publishedAt: new Date(), createdById: authorId },
    });

    // Emergency notices go through broadcastEmergency (notices_urgent / emergency).
    // Normal published notices get a standard push; guard against EMERGENCY to avoid double-send.
    if (category !== 'EMERGENCY') {
      const body = (notice.body ?? notice.title ?? '').slice(0, 140);
      void this.push.sendToSociety(
        societyId,
        NOTICE_AUDIENCE,
        { title: notice.title, body, category: 'notices' },
        { type: 'NOTICE_PUBLISHED', entityId: String(notice.id) },
      ); // PushService.send/sendToSociety never reject (they log failures).
    }

    // WhatsApp copy, only once a WhatsApp provider is actually integrated.
    // Until then this queried every resident's phone on each notice to hand
    // them to a stub that sent nothing.
    if (this.whatsapp.isAvailable()) {
      void this.prisma.user
        .findMany({ where: { societyId, role: 'RESIDENT' }, select: { phone: true } })
        .then((users) => {
          const phones = users.map((u) => u.phone).filter(Boolean) as string[];
          if (phones.length > 0) {
            const body = `[${category ?? 'Notice'}] ${notice.title}: ${notice.body ?? ''}`.slice(
              0,
              1000,
            );
            return this.whatsapp.broadcastToSociety(phones, body);
          }
          return undefined;
        })
        .catch((err: unknown) => {
          console.warn(`[notice] WhatsApp copy failed: ${(err as Error).message}`);
        });
    }

    return notice;
  }

  async broadcastEmergency(societyId: string, dto: BroadcastDto, authorId?: string) {
    const notice = await this.prisma.notice.create({
      data: {
        societyId,
        title: dto.title,
        body: dto.message,
        category: 'EMERGENCY',
        isPinned: dto.severity === 'EMERGENCY',
        publishedAt: new Date(),
        createdById: authorId,
      },
    });

    const sentAt = notice.publishedAt!.toISOString();
    this.realtime.emitToSociety(societyId, 'emergency:broadcast', {
      title: dto.title,
      message: dto.message,
      severity: dto.severity,
      sentAt,
    });

    // Only EMERGENCY severity takes over the screen. INFO and WARNING used the
    // unregistered 'emergency' category, which mapped to the SOS channel and
    // made a water-cut notice ring like a panic alert.
    const isEmergency = dto.severity === 'EMERGENCY';
    await this.push.sendToSociety(
      societyId,
      BROADCAST_AUDIENCE,
      {
        title: dto.title,
        body: dto.message,
        critical: isEmergency,
        category: isEmergency ? 'emergency_sos' : 'notices_urgent',
      },
      {
        type: 'EMERGENCY_BROADCAST',
        entityId: notice.id,
        noticeId: notice.id,
        severity: dto.severity,
      },
    );

    return notice;
  }

  async getEmergencyBroadcasts(societyId: string, limit = 5) {
    return this.prisma.notice.findMany({
      where: { societyId, category: 'EMERGENCY' },
      orderBy: { publishedAt: 'desc' },
      take: limit,
      include: AUTHOR,
    });
  }

  async getPolls(societyId: string, userId?: string) {
    const polls = await this.prisma.poll.findMany({
      where: { societyId, deadline: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    const myResident = userId
      ? await this.prisma.resident.findUnique({ where: { userId } }).catch(() => null)
      : null;
    const pollIds = polls.map((p) => p.id);
    const votes = pollIds.length
      ? await this.prisma.pollVote.findMany({ where: { pollId: { in: pollIds } } })
      : [];

    return polls.map((poll) => {
      const opts = Array.isArray(poll.options) ? (poll.options as string[]) : [];
      const pollVotes = votes.filter((v) => v.pollId === poll.id);
      const counts: Record<number, number> = {};
      for (const v of pollVotes) {
        const sel = Array.isArray(v.selectedOptions) ? (v.selectedOptions as number[]) : [];
        for (const idx of sel) counts[idx] = (counts[idx] ?? 0) + 1;
      }
      const mine = myResident ? pollVotes.find((v) => v.residentId === myResident.id) : null;
      const mineSel =
        mine && Array.isArray(mine.selectedOptions) ? (mine.selectedOptions as number[]) : [];
      return {
        id: poll.id,
        question: poll.question,
        closesAt: poll.deadline.toISOString(),
        totalVotes: pollVotes.length,
        options: opts.map((label, idx) => ({ id: String(idx), label, votes: counts[idx] ?? 0 })),
        votedOptionId: mineSel.length ? String(mineSel[0]) : null,
      };
    });
  }

  async vote(pollId: string, userId: string, societyId: string, selectedOptions: number[]) {
    if (!Array.isArray(selectedOptions) || selectedOptions.length === 0) {
      throw new BadRequestException({
        code: 'VOTE_EMPTY',
        message: 'Select at least one option',
      });
    }

    const resident = await requireResidentByUserId(this.prisma, userId);
    if (resident.user.societyId !== societyId) {
      throw new ForbiddenException({
        code: 'RESIDENT_SOCIETY_MISMATCH',
        message: 'Resident is not in this society context',
      });
    }

    const poll = await this.prisma.poll.findUnique({ where: { id: pollId } });
    if (!poll) throw new NotFoundException('Poll not found');
    if (poll.societyId !== societyId) {
      throw new ForbiddenException({
        code: 'POLL_SOCIETY_MISMATCH',
        message: 'Poll belongs to another society',
      });
    }
    if (poll.deadline.getTime() <= Date.now()) {
      throw new GoneException({ code: 'POLL_CLOSED', message: 'Voting has closed for this poll' });
    }

    const options = Array.isArray(poll.options) ? (poll.options as string[]) : [];
    if (options.length === 0) {
      throw new BadRequestException({ code: 'POLL_MISCONFIGURED', message: 'Poll has no options' });
    }

    const uniqueIdx = [...new Set(selectedOptions)];
    for (const idx of uniqueIdx) {
      if (!Number.isInteger(idx) || idx < 0 || idx >= options.length) {
        throw new BadRequestException({
          code: 'INVALID_OPTION_INDEX',
          message: `Invalid option index: ${idx}`,
          maxIndex: options.length - 1,
        });
      }
    }

    return this.prisma.pollVote.upsert({
      where: { pollId_residentId: { pollId, residentId: resident.id } },
      create: { pollId, residentId: resident.id, selectedOptions: uniqueIdx },
      update: { selectedOptions: uniqueIdx },
    });
  }

  async getPollResults(pollId: string, societyId: string) {
    const poll = await this.prisma.poll.findUnique({ where: { id: pollId } });
    if (!poll) throw new NotFoundException('Poll not found');
    if (poll.societyId !== societyId) {
      throw new ForbiddenException({
        code: 'POLL_SOCIETY_MISMATCH',
        message: 'Poll belongs to another society',
      });
    }
    const options = Array.isArray(poll.options) ? (poll.options as string[]) : [];
    const votes = await this.prisma.pollVote.findMany({ where: { pollId } });
    const total = votes.length;

    const counts: Record<number, number> = {};
    for (const vote of votes) {
      const selected = Array.isArray(vote.selectedOptions)
        ? (vote.selectedOptions as number[])
        : [];
      for (const idx of selected) {
        counts[idx] = (counts[idx] ?? 0) + 1;
      }
    }

    return {
      options: options.map((text, idx) => ({
        text,
        count: counts[idx] ?? 0,
        percentage: total > 0 ? Math.round(((counts[idx] ?? 0) / total) * 100) : 0,
      })),
    };
  }

  async deleteNotice(id: string, societyId: string) {
    const notice = await this.prisma.notice.findUnique({ where: { id } });
    if (!notice) throw new NotFoundException('Notice not found');
    if (notice.societyId !== societyId)
      throw new ForbiddenException('Notice belongs to another society');
    return this.prisma.notice.delete({ where: { id } });
  }

  async updateNotice(id: string, societyId: string, dto: UpdateNoticeDto) {
    const notice = await this.prisma.notice.findUnique({ where: { id } });
    if (!notice) throw new NotFoundException('Notice not found');
    if (notice.societyId !== societyId)
      throw new ForbiddenException('Notice belongs to another society');
    const { category, ...rest } = dto as any;
    return this.prisma.notice.update({
      where: { id },
      data: { ...(category !== undefined ? { category } : {}), ...rest },
    });
  }

  /**
   * Explicit pin (always sets isPinned=true). Symmetric with unpinNotice
   * (which sets false). The earlier `togglePin` flipped state on each call,
   * which is racy when two admins click simultaneously: both see "unpinned"
   * → both toggle to "pinned" → second click silently no-ops. Explicit
   * set-true / set-false keeps the result deterministic regardless of order.
   */
  async pinNotice(id: string, societyId: string) {
    const notice = await this.prisma.notice.findUnique({ where: { id } });
    if (!notice) throw new NotFoundException('Notice not found');
    if (notice.societyId !== societyId)
      throw new ForbiddenException('Notice belongs to another society');
    return this.prisma.notice.update({
      where: { id },
      data: { isPinned: true },
    });
  }

  // ── Admin methods ────────────────────────────────────────────────────────────

  async createPoll(
    societyId: string,
    dto: { question: string; options: string[]; deadline: string; isAnonymous: boolean },
  ) {
    return this.prisma.poll.create({
      data: {
        societyId,
        question: dto.question,
        options: dto.options,
        deadline: new Date(dto.deadline),
        isAnonymous: dto.isAnonymous,
      },
    });
  }

  /**
   * Admin poll list.
   *
   * `Poll` has no status column — a poll is closed purely by its deadline
   * passing (and `closePoll` works by setting the deadline to now). The admin
   * screen renders `poll.status` and gates its "Close Poll" button on
   * `status === 'ACTIVE'`, so with no status in the payload every poll rendered
   * as neither active nor closed: an expired poll kept sitting in the list
   * looking live, with no way to close it. Derive it here so there is exactly
   * one definition of "closed" and every client agrees.
   */
  async getAllPolls(societyId: string) {
    const polls = await this.prisma.poll.findMany({
      where: { societyId },
      include: { _count: { select: { votes: true } } },
      orderBy: { createdAt: 'desc' },
    });

    const now = Date.now();
    return polls.map((poll) => {
      const isClosed = poll.deadline.getTime() <= now;
      return {
        ...poll,
        options: Array.isArray(poll.options) ? poll.options : [],
        voteCount: poll._count.votes,
        // `totalVotes` is the name the admin screen reads; `voteCount` kept for
        // any existing consumer.
        totalVotes: poll._count.votes,
        status: isClosed ? 'CLOSED' : 'ACTIVE',
        isClosed,
        closesAt: poll.deadline.toISOString(),
      };
    });
  }

  async closePoll(pollId: string, societyId: string) {
    await requireOwnedById(
      () => this.prisma.poll.findUnique({ where: { id: pollId } }),
      societyId,
      'Poll',
    );
    const updated = await this.prisma.poll.update({
      where: { id: pollId },
      data: { deadline: new Date() },
    });
    return { ...updated, status: 'CLOSED', isClosed: true };
  }

  // ── Property admin methods ───────────────────────────────────────────────────

  async getPropertyListings(societyId: string, status?: string) {
    return this.prisma.propertyListing.findMany({
      where: { societyId, ...(status ? { status: status as any } : {}) },
      include: { resident: { include: { user: true, flat: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async approvePropertyListing(id: string, societyId: string) {
    await requireOwnedById(
      () => this.prisma.propertyListing.findUnique({ where: { id } }),
      societyId,
      'Property listing',
    );
    return this.prisma.propertyListing.update({ where: { id }, data: { status: 'ACTIVE' } });
  }

  async rejectPropertyListing(id: string, societyId: string, reason?: string) {
    await requireOwnedById(
      () => this.prisma.propertyListing.findUnique({ where: { id } }),
      societyId,
      'Property listing',
    );
    return this.prisma.propertyListing.update({
      where: { id },
      data: { status: 'WITHDRAWN', ...(reason ? { description: reason } : {}) },
    });
  }

  // ── Travel admin methods ─────────────────────────────────────────────────────

  async getTravelPauses(societyId: string, status?: string) {
    return this.prisma.travelPause.findMany({
      where: {
        resident: { user: { societyId } },
        ...(status ? { status: status as any } : {}),
      },
      include: { resident: { include: { user: true, flat: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async approveTravelPause(id: string) {
    return this.prisma.travelPause.update({ where: { id }, data: { status: 'ACTIVE' } });
  }

  async rejectTravelPause(id: string) {
    return this.prisma.travelPause.update({ where: { id }, data: { status: 'CANCELLED' } });
  }

  // ── Resident Travel Pause methods ─────────────────────────

  async createTravelPause(
    userId: string,
    societyId: string,
    dto: { startDate: string; returnDate: string; servicesPaused: string[]; reason?: string },
  ) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    if (resident.flat.societyId !== societyId) {
      throw new ForbiddenException({
        code: 'TRAVEL_SOCIETY_MISMATCH',
        message: 'Travel pause must be created in your society context',
      });
    }

    const startDate = new Date(dto.startDate);
    const returnDate = new Date(dto.returnDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(returnDate.getTime())) {
      throw new BadRequestException({
        code: 'INVALID_DATE',
        message: 'Invalid start or return date',
      });
    }
    if (returnDate < startDate) {
      throw new BadRequestException({
        code: 'INVALID_RANGE',
        message: 'Return date must be on or after start date',
      });
    }

    const overlap = await this.prisma.travelPause.findFirst({
      where: {
        residentId: resident.id,
        status: { in: ['PENDING', 'ACTIVE'] },
        AND: [{ startDate: { lte: returnDate } }, { returnDate: { gte: startDate } }],
      },
    });
    if (overlap) {
      throw new ConflictException({
        code: 'TRAVEL_OVERLAP',
        message: 'Another travel pause overlaps these dates',
        conflictingId: overlap.id,
      });
    }

    return this.prisma.travelPause.create({
      data: {
        residentId: resident.id,
        startDate,
        returnDate,
        servicesPaused: Array.isArray(dto.servicesPaused) ? dto.servicesPaused : [],
        ...(dto.reason ? { reason: dto.reason.slice(0, 500) } : {}),
      },
      include: { resident: { include: { user: true, flat: true } } },
    });
  }

  async getMyTravelPauses(userId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    return this.prisma.travelPause.findMany({
      where: { residentId: resident.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async reportTravelReturn(userId: string, pauseId: string, actualReturnDate: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    return this.prisma.travelPause.update({
      where: { id: pauseId, residentId: resident.id },
      data: {
        status: 'COMPLETED' as any,
        actualReturnDate: new Date(actualReturnDate),
      },
    });
  }

  // ── Resident Property Listing methods ──────────────────────

  async createPropertyListing(
    userId: string,
    societyId: string,
    dto: { areaSqft: number; price: number; furnished: boolean; description?: string },
  ) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    if (resident.flat.societyId !== societyId) {
      throw new ForbiddenException({
        code: 'PROPERTY_SOCIETY_MISMATCH',
        message: 'Listing must be created in your society context',
      });
    }
    return this.prisma.propertyListing.create({
      data: {
        residentId: resident.id,
        societyId,
        areaSqft: dto.areaSqft,
        price: dto.price as any,
        furnished: dto.furnished,
        description: dto.description,
      },
      include: { resident: { include: { user: true, flat: true } } },
    });
  }

  async getMyListingsFromUser(userId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    return this.prisma.propertyListing.findMany({
      where: { residentId: resident.id },
      include: { resident: { include: { user: true, flat: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getAllListingsForSociety(societyId: string) {
    return this.prisma.propertyListing.findMany({
      where: { status: 'ACTIVE', societyId },
      include: { resident: { include: { user: true, flat: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async expressPropertyInterest(userId: string, societyId: string, listingId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    if (resident.flat.societyId !== societyId) {
      throw new ForbiddenException({
        code: 'LISTING_SOCIETY_MISMATCH',
        message: 'Listing interest must use your society context',
      });
    }

    const listing = await this.prisma.propertyListing.findUnique({ where: { id: listingId } });
    if (!listing) throw new NotFoundException('Listing not found');
    if (listing.societyId !== societyId) {
      throw new ForbiddenException({
        code: 'LISTING_OTHER_SOCIETY',
        message: 'Listing is in another society',
      });
    }
    if (listing.status !== 'ACTIVE') {
      throw new GoneException({
        code: 'LISTING_UNAVAILABLE',
        message: 'This listing is no longer available',
        status: listing.status,
      });
    }
    if (listing.residentId === resident.id) {
      throw new BadRequestException({
        code: 'LISTING_OWNED',
        message: 'Cannot express interest on your own listing',
      });
    }

    return this.prisma.propertyInterest.upsert({
      where: { listingId_residentId: { listingId, residentId: resident.id } },
      create: { listingId, residentId: resident.id },
      update: {},
      include: { resident: { include: { user: true, flat: true } } },
    });
  }
}
