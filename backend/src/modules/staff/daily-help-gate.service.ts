import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DomesticAttendanceStatus, DomesticHelpRole, Prisma } from '@prisma/client';

import { istDateOf } from './attendance-time';
import { isSecurityStaff } from './security-staff';
import { PushService } from '../../common/notification/push.service';
import { formatIstDate, formatIstFriendly } from '../../common/utils/ist-time.util';
import { PrismaService } from '../../prisma/prisma.service';

/** Days the helper already counts as in: the gate does not overwrite them. */
const IN_TODAY = new Set<DomesticAttendanceStatus>([
  DomesticAttendanceStatus.PRESENT,
  DomesticAttendanceStatus.HALF_DAY,
]);

const ROLE_WORD: Record<DomesticHelpRole, string> = {
  COOK: 'cook',
  MAID: 'maid',
  DRIVER: 'driver',
  GARDENER: 'gardener',
  OTHER: 'helper',
};

/** "B-204" typed at the gate: a block, a dash, the start of a flat number. */
const BLOCK_FLAT = /^([a-z0-9]+)\s*-\s*([a-z0-9]+)$/i;

const flatLabel = (flat: { block: string; number: string }) =>
  flat.block ? `${flat.block}-${flat.number}` : flat.number;

/**
 * Daily help at the gate (BRD 3.1.1 "domestic help … with recurring
 * approvals"). A resident marks a helper as one the guard may let in without
 * calling (`DomesticHelp.gateAccess`); the guard finds them here and lets them
 * in, which marks the day present on the resident's own attendance row
 * (`<helperId>_<IST day>`, the key DomesticHelpService.markAttendance uses)
 * and tells the flat.
 *
 * DomesticHelp has no societyId of its own, so the tenant extension does not
 * scope it: every query here scopes through the resident's flat.
 */
@Injectable()
export class DailyHelpGateService {
  constructor(
    private prisma: PrismaService,
    private push: PushService,
  ) {}

  /** GET /staff/daily-help: the approved helpers, by name, with whether each is in today. */
  async list(userId: string, societyId: string, search?: string) {
    await this.requireGuard(userId, societyId);
    const needle = search?.trim();
    const where: Prisma.DomesticHelpWhereInput = {
      isActive: true,
      gateAccess: true,
      resident: { flat: { societyId } },
    };
    if (needle) {
      const or: Prisma.DomesticHelpWhereInput[] = [
        { name: { contains: needle, mode: 'insensitive' } },
        { resident: { flat: { number: { contains: needle, mode: 'insensitive' } } } },
      ];
      const typed = BLOCK_FLAT.exec(needle);
      if (typed) {
        or.push({
          resident: {
            flat: {
              block: { equals: typed[1], mode: 'insensitive' },
              number: { startsWith: typed[2] },
            },
          },
        });
      }
      where.OR = or;
    }
    const rows = await this.prisma.domesticHelp.findMany({
      where,
      orderBy: { name: 'asc' },
      take: 100,
      // The gate needs a name, a face and a flat; never the helper's phone.
      select: {
        id: true,
        name: true,
        role: true,
        photoUrl: true,
        resident: { select: { flat: { select: { block: true, number: true } } } },
        attendance: { where: { date: istDateOf(new Date()) }, select: { status: true }, take: 1 },
      },
    });
    return rows.map((h) => ({
      id: h.id,
      name: h.name,
      role: h.role,
      photoUrl: h.photoUrl ?? null,
      flat: flatLabel(h.resident.flat),
      inToday: h.attendance.some((a) => IN_TODAY.has(a.status)),
    }));
  }

  /**
   * POST /staff/daily-help/:id/arrived. Once a day: a second tap, or a day
   * the resident already marked present or half, changes nothing and sends
   * nothing. A day they marked absent becomes present — the helper came.
   */
  async letIn(userId: string, societyId: string, helperId: string) {
    await this.requireGuard(userId, societyId);
    const help = await this.prisma.domesticHelp.findFirst({
      where: { id: helperId, isActive: true, gateAccess: true, resident: { flat: { societyId } } },
      select: {
        id: true,
        name: true,
        role: true,
        resident: { select: { userId: true, flat: { select: { block: true, number: true } } } },
      },
    });
    if (!help) {
      throw new NotFoundException({
        code: 'HELPER_NOT_ON_GATE_LIST',
        message: 'This helper is not on the gate list. Call the flat before letting them in.',
      });
    }

    const now = new Date();
    const key = `${help.id}_${formatIstDate(now)}`;
    const before = await this.prisma.domesticAttendance.findUnique({
      where: { id: key },
      select: { status: true },
    });
    if (before && IN_TODAY.has(before.status)) {
      return { id: help.id, inToday: true, alreadyIn: true };
    }

    await this.prisma.domesticAttendance.upsert({
      where: { id: key },
      create: {
        id: key,
        domesticHelpId: help.id,
        date: istDateOf(now),
        status: DomesticAttendanceStatus.PRESENT,
      },
      update: { status: DomesticAttendanceStatus.PRESENT },
    });

    // "Fri, 4 Dec, 8:05 am" → "8:05 am". send() never rejects; it logs its own failures.
    const time = formatIstFriendly(now).split(', ').pop();
    await this.push.send(
      help.resident.userId,
      {
        title: `${help.name} (${ROLE_WORD[help.role] ?? 'helper'}) came in`,
        body: `Let in at the gate at ${time}. Today is marked present in Daily help.`,
        category: 'daily_help',
        collapseKey: `daily-help:${key}`,
      },
      { type: 'DOMESTIC_HELP_ARRIVED', entityId: help.id },
    );
    return { id: help.id, inToday: true, alreadyIn: false };
  }

  /** A guard of this society. */
  private async requireGuard(userId: string, societyId: string) {
    const staff = await this.prisma.staffMember.findUnique({
      where: { userId },
      select: { societyId: true, department: true, categories: true },
    });
    if (!staff || staff.societyId !== societyId) {
      throw new NotFoundException('Staff profile not found');
    }
    if (!isSecurityStaff(staff)) {
      throw new ForbiddenException({
        code: 'SECURITY_STAFF_ONLY',
        message: 'Only security staff let daily help in at the gate.',
      });
    }
  }
}
