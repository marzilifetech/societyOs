import {
  BadRequestException,
  Injectable,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { SendKudosDto } from './dto/staff-community.dto';
import { COLLEAGUE_SELECT } from '../../common/prisma-selects';
import { RealtimeGateway } from '../../common/realtime/realtime.gateway';
import { S3Service } from '../../common/storage/s3.service';
import { PrismaService } from '../../prisma/prisma.service';

/** How far back society emergency broadcasts appear in the staff notice list. */
const BROADCAST_LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000;

/** A message's sender: their name only, as on every colleague-facing list. */
const SENDER_SELECT = { select: { id: true, user: { select: COLLEAGUE_SELECT } } } as const;

type WithSender = { sender?: { user?: { name?: string | null } | null } | null };

function senderName(m: WithSender): string | null {
  return m.sender?.user?.name ?? null;
}

/** The message as the app reads it: the sender's name, not the sender row. */
function withSenderName<T extends WithSender>(
  m: T,
): Omit<T, 'sender'> & { senderName: string | null } {
  const { sender: _sender, ...rest } = m;
  return { ...rest, senderName: senderName(m) };
}

@Injectable()
export class StaffCommunityService {
  constructor(
    private prisma: PrismaService,
    private s3: S3Service,
    private realtime: RealtimeGateway,
  ) {}

  private async resolveStaffId(userId: string): Promise<string> {
    const staff = await this.prisma.staffMember.findUnique({ where: { userId } });
    if (!staff) throw new NotFoundException('Staff profile not found');
    return staff.id;
  }

  /**
   * Staff notices, plus the society's emergency broadcasts from the last
   * month. Broadcasts are pushed to staff, and tapping one opens this list,
   * which used to show only staff notices — so the alert was nowhere to be found.
   */
  async getNotices(societyId: string) {
    const now = new Date();
    const since = new Date(now.getTime() - BROADCAST_LOOKBACK_MS);
    const [staffNotices, broadcasts] = await Promise.all([
      this.prisma.staffNotice.findMany({
        where: { societyId, OR: [{ publishedAt: null }, { publishedAt: { lte: now } }] },
        orderBy: [{ pinnedUntil: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
      }),
      this.prisma.notice.findMany({
        where: {
          societyId,
          category: 'EMERGENCY',
          publishedAt: { gte: since, lte: now },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        select: {
          id: true,
          title: true,
          body: true,
          isPinned: true,
          publishedAt: true,
          expiresAt: true,
          createdAt: true,
          // Who posted it (name only), for "Posted by …" in the staff app.
          createdBy: { select: { name: true } },
        },
        orderBy: { publishedAt: 'desc' },
        take: 20,
      }),
    ]);
    const fromSociety = broadcasts.map((b) => ({
      id: b.id,
      societyId,
      title: b.title,
      body: b.body,
      category: 'SAFETY' as const,
      publishedAt: b.publishedAt,
      pinnedUntil: b.isPinned
        ? (b.expiresAt ?? new Date(now.getTime() + BROADCAST_LOOKBACK_MS))
        : null,
      createdAt: b.createdAt,
      createdBy: b.createdBy,
      source: 'society' as const,
    }));
    const pinned = (n: { pinnedUntil: Date | null }) =>
      n.pinnedUntil && n.pinnedUntil > now ? 1 : 0;
    const when = (n: { publishedAt: Date | null; createdAt: Date }) =>
      (n.publishedAt ?? n.createdAt).getTime();
    return [...fromSociety, ...staffNotices.map((n) => ({ ...n, source: 'staff' as const }))].sort(
      (a, b) => pinned(b) - pinned(a) || when(b) - when(a),
    );
  }

  /**
   * The groups this staff member is in, each with its size and its last
   * message (by name). The app read `memberCount` and `lastMessage`, which
   * were never sent, so every group said "undefined members".
   */
  async getMyGroups(userId: string) {
    const staffId = await this.resolveStaffId(userId);
    const groups = await this.prisma.staffMessageGroup.findMany({
      where: { memberIds: { has: staffId } },
      orderBy: { createdAt: 'desc' },
    });
    if (!groups.length) return [];
    const latest = await this.prisma.staffMessage.findMany({
      where: { groupId: { in: groups.map((g) => g.id) } },
      orderBy: { createdAt: 'desc' },
      distinct: ['groupId'],
      select: { groupId: true, body: true, createdAt: true, sender: SENDER_SELECT },
    });
    const lastByGroup = new Map(latest.map((m) => [m.groupId, m]));
    return groups.map((g) => {
      const last = lastByGroup.get(g.id);
      return {
        ...g,
        memberCount: g.memberIds.length,
        lastMessage: last
          ? { body: last.body, createdAt: last.createdAt, senderName: senderName(last) }
          : null,
      };
    });
  }

  async getMessages(userId: string, groupId: string, cursor?: string, take = 50) {
    const staffId = await this.resolveStaffId(userId);
    const group = await this.prisma.staffMessageGroup.findUnique({ where: { id: groupId } });
    if (!group) throw new NotFoundException('Group not found');
    if (!group.memberIds.includes(staffId)) throw new ForbiddenException('Not a group member');
    const rows = await this.prisma.staffMessage.findMany({
      where: { groupId },
      orderBy: { createdAt: 'desc' },
      take,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      include: { sender: SENDER_SELECT },
    });
    // Each message names its sender: the chat showed colleagues' messages
    // with no name at all.
    return rows.map(withSenderName);
  }

  async sendMessage(userId: string, groupId: string, body: string) {
    const staffId = await this.resolveStaffId(userId);
    const group = await this.prisma.staffMessageGroup.findUnique({ where: { id: groupId } });
    if (!group) throw new NotFoundException('Group not found');
    if (!group.memberIds.includes(staffId)) throw new ForbiddenException('Not a group member');
    const created = await this.prisma.staffMessage.create({
      data: {
        societyId: group.societyId,
        groupId,
        senderId: staffId,
        body,
      },
      include: { sender: SENDER_SELECT },
    });
    const msg = withSenderName(created);
    this.realtime.emit(`staff:msg:${groupId}`, 'staff:msg', msg);
    return msg;
  }

  async getTrainingMaterials(societyId: string, category?: string) {
    const items = await this.prisma.trainingMaterial.findMany({
      where: { societyId, ...(category ? { category } : {}) },
      orderBy: { createdAt: 'desc' },
    });
    return items.map((it) => ({
      ...it,
      signedUrl: it.fileUrl ? this.s3.getSignedReadUrl(it.fileUrl) : null,
    }));
  }

  async getRecognitions(societyId: string, staffId?: string) {
    const rows = await this.prisma.recognition.findMany({
      where: { societyId, ...(staffId ? { staffId } : {}) },
      include: {
        // Names only: this board is read by every colleague, and it used to
        // carry each person's full user row (phone, email, DOB…).
        staff: { select: { id: true, designation: true, user: { select: COLLEAGUE_SELECT } } },
        awardedBy: { select: { id: true, designation: true, user: { select: COLLEAGUE_SELECT } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    // The staff app renders these two names; they were never returned, so
    // every card on the board read "undefined".
    return rows.map((r) => ({
      ...r,
      staffName: r.staff?.user?.name ?? null,
      awardedByName: r.awardedBy?.user?.name ?? null,
    }));
  }

  /**
   * Kudos for a colleague. The colleague must be staff of the same society:
   * the id was written as given, so another society's staff member could be
   * put on this board, their name shown to every colleague here. Kudos to
   * yourself is refused.
   */
  async sendKudos(userId: string, societyId: string, dto: SendKudosDto) {
    const fromStaffId = await this.resolveStaffId(userId);
    if (dto.staffId === fromStaffId) {
      throw new BadRequestException({
        code: 'KUDOS_TO_SELF',
        message: 'Kudos are for a colleague. Pick someone else.',
      });
    }
    const colleague = await this.prisma.staffMember.findFirst({
      where: { id: dto.staffId, societyId },
      select: { id: true },
    });
    if (!colleague) {
      throw new NotFoundException({
        code: 'STAFF_NOT_FOUND',
        message: 'That colleague is not on the staff of this society.',
      });
    }
    return this.prisma.recognition.create({
      data: {
        societyId,
        staffId: dto.staffId,
        message: dto.message,
        awardedById: fromStaffId,
      },
    });
  }

  async getStaffList(societyId: string) {
    const members = await this.prisma.staffMember.findMany({
      where: { societyId },
      select: { id: true, user: { select: { name: true } } },
      orderBy: { user: { name: 'asc' } },
    });
    return members.map((m) => ({ id: m.id, name: m.user.name ?? 'Unknown' }));
  }
}
