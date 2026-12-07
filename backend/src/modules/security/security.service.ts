import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { requireOwnedById } from '../../common/tenancy/require-owned.util';
import { istDayBounds } from '../../common/utils/ist-time.util';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SecurityService {
  constructor(private prisma: PrismaService) {}

  // --- Incidents ---

  /**
   * Incidents, each with its `reporter` — the name, and the flat when a
   * resident reported it. `reportedBy` is a bare user id with no relation, so
   * the admin's "Reported by" and "Flat" were always "—". One lookup for the
   * whole page.
   */
  async getIncidents(societyId: string, status?: string) {
    const incidents = await this.prisma.securityIncident.findMany({
      where: { societyId, ...(status ? { status: status as any } : {}) },
      orderBy: { createdAt: 'desc' },
    });
    const ids = [...new Set(incidents.map((i) => i.reportedBy))];
    const reporters = ids.length
      ? await this.prisma.user.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            name: true,
            resident: { select: { flat: { select: { block: true, number: true } } } },
          },
        })
      : [];
    const byId = new Map(reporters.map((u) => [u.id, u]));
    return incidents.map((incident) => {
      const user = byId.get(incident.reportedBy);
      return {
        ...incident,
        reporter: user ? { name: user.name, flat: user.resident?.flat ?? null } : null,
      };
    });
  }

  async reportIncident(
    societyId: string,
    reportedBy: string,
    dto: { type: string; description: string; severity?: string },
  ) {
    return this.prisma.securityIncident.create({
      data: {
        societyId,
        reportedBy,
        type: dto.type as any,
        description: dto.description,
        severity: (dto.severity as any) ?? 'LOW',
      },
    });
  }

  async updateIncident(
    id: string,
    societyId: string,
    dto: { status?: string; resolution?: string },
  ) {
    await requireOwnedById(
      () => this.prisma.securityIncident.findUnique({ where: { id } }),
      societyId,
      'Incident',
    );
    return this.prisma.securityIncident.update({
      where: { id },
      data: {
        ...(dto.status ? { status: dto.status as any } : {}),
        ...(dto.resolution ? { resolution: dto.resolution, resolvedAt: new Date() } : {}),
      },
    });
  }

  // --- Rounds ---

  async startRound(societyId: string, staffId: string) {
    const staff = await this.prisma.staffMember.findFirst({
      where: { userId: staffId, societyId },
    });
    if (!staff) throw new NotFoundException('Staff member not found');
    return this.prisma.securityRound.create({
      data: { societyId, staffId: staff.id, status: 'IN_PROGRESS' },
    });
  }

  async completeRound(roundId: string, societyId: string, staffUserId: string, notes?: string) {
    const round = await requireOwnedById(
      () => this.prisma.securityRound.findUnique({ where: { id: roundId } }),
      societyId,
      'Round',
    );
    const completedAt = new Date();
    const durationMin = Math.round((completedAt.getTime() - round.startedAt.getTime()) / 60000);
    return this.prisma.securityRound.update({
      where: { id: roundId },
      data: { status: 'COMPLETED', completedAt, durationMin, ...(notes ? { notes } : {}) },
    });
  }

  async getRounds(societyId: string, date?: string) {
    const where: Prisma.SecurityRoundWhereInput = { societyId };
    // The day in India; setHours() ran on the server's UTC clock.
    const day = date ? istDayBounds(date) : null;
    if (day) where.startedAt = day;
    return this.prisma.securityRound.findMany({
      where,
      // The guard's name and role only — not their whole user record.
      include: { staff: { select: { designation: true, user: { select: { name: true } } } } },
      orderBy: { startedAt: 'desc' },
      take: 50,
    });
  }
}
