import { Injectable, NotFoundException } from '@nestjs/common';
import { FeedbackCategory } from '@prisma/client';

import { SubmitFeedbackDto } from './dto/feedback.dto';
import { toEnumKey } from '../../common/utils/dto-transforms';
import { PrismaService } from '../../prisma/prisma.service';

/** A FeedbackCategory for a key or app label; other labels file under OTHER and are kept as the topic. */
export function feedbackCategoryFor(input?: string): {
  category: FeedbackCategory;
  topic: string | null;
} {
  if (!input) return { category: FeedbackCategory.OTHER, topic: null };
  const key = String(toEnumKey(input));
  if ((Object.values(FeedbackCategory) as string[]).includes(key)) {
    return { category: key as FeedbackCategory, topic: null };
  }
  return { category: FeedbackCategory.OTHER, topic: input.trim() };
}

/** The states as the resident app names them (it shows "Received", "Reviewed", "Actioned"). */
const APP_STATUS: Record<string, string> = {
  SUBMITTED: 'RECEIVED',
  ACKNOWLEDGED: 'REVIEWED',
  RESOLVED: 'ACTIONED',
};

/**
 * What the resident app reads: `subject` (the first line), `submittedAt`, the
 * status in its own names — every item read "Received" — and, for a topic
 * stored as OTHER with "[Topic]" leading the message, that topic as the
 * category instead of "OTHER", with the tag out of the subject. Resident
 * routes only; the admin console reads the stored values.
 */
function withAppAliases<
  T extends { message: string; createdAt: Date; status: string; category: string },
>(fb: T) {
  const firstLine = fb.message.split('\n')[0];
  const tagged = fb.category === 'OTHER' ? /^\[([^\]\n]{1,40})\]\s*(.*)$/.exec(firstLine) : null;
  return {
    ...fb,
    ...(tagged ? { category: tagged[1].trim() } : {}),
    subject: (tagged ? tagged[2] : firstLine).slice(0, 150),
    status: APP_STATUS[fb.status] ?? fb.status,
    submittedAt: fb.createdAt,
  };
}

@Injectable()
export class FeedbackService {
  constructor(private prisma: PrismaService) {}

  async submitFeedback(userId: string, societyId: string, dto: SubmitFeedbackDto) {
    const resident = await this.prisma.resident.findFirst({ where: { user: { id: userId } } });
    if (!resident) throw new NotFoundException('Resident not found');
    const { category, topic } = feedbackCategoryFor(dto.category);
    // Feedback has no subject or topic column: both lead the message.
    const heading = [topic && `[${topic}]`, dto.subject?.trim()].filter(Boolean).join(' ');
    const created = await this.prisma.feedback.create({
      data: {
        residentId: resident.id,
        societyId,
        category,
        message: heading ? `${heading}\n\n${dto.message}` : dto.message,
        isAnonymous: dto.isAnonymous ?? false,
        rating: dto.rating,
      },
    });
    return withAppAliases(created);
  }

  async getMyFeedback(userId: string) {
    const resident = await this.prisma.resident.findFirst({ where: { user: { id: userId } } });
    if (!resident) return [];
    const rows = await this.prisma.feedback.findMany({
      where: { residentId: resident.id },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(withAppAliases);
  }

  async getAll(societyId: string, status?: string) {
    const rows = await this.prisma.feedback.findMany({
      where: { societyId, ...(status ? { status: status as any } : {}) },
      include: {
        resident: {
          include: {
            user: { select: { name: true } },
            flat: { select: { block: true, number: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(withoutAnonymousAuthor);
  }

  markReviewed(id: string, societyId: string, adminReply?: string) {
    return this.setStatus(id, societyId, 'ACKNOWLEDGED', adminReply);
  }

  resolve(id: string, societyId: string, adminReply?: string) {
    return this.setStatus(id, societyId, 'RESOLVED', adminReply);
  }

  /**
   * Looked up by id and society together: the tenant extension does not scope
   * a lookup by id, so the id alone would let an admin mark, and reply on,
   * another society's feedback.
   */
  private async setStatus(
    id: string,
    societyId: string,
    status: 'ACKNOWLEDGED' | 'RESOLVED',
    adminReply?: string,
  ) {
    const fb = await this.prisma.feedback.findFirst({ where: { id, societyId } });
    if (!fb) throw new NotFoundException('Feedback not found');
    const updated = await this.prisma.feedback.update({
      where: { id },
      data: { status, ...(adminReply ? { adminReply } : {}) },
    });
    return withoutAnonymousAuthor(updated);
  }
}

/**
 * Anonymous feedback leaves the server without its author: no resident, no
 * residentId.
 */
function withoutAnonymousAuthor<T extends { isAnonymous: boolean; residentId: string }>(row: T) {
  if (!row.isAnonymous) return row;
  const {
    residentId: _residentId,
    resident: _resident,
    ...rest
  } = row as T & {
    resident?: unknown;
  };
  return { ...rest, resident: null };
}
