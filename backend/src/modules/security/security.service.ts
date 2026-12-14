import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { IncidentSeverity, Prisma, UserRole } from '@prisma/client';

import type { ReportIncidentDto, UpdateIncidentDto } from './dto/security.dto';
import { PushService } from '../../common/notification/push.service';
import { requireOwnedById } from '../../common/tenancy/require-owned.util';
import { istDayBounds } from '../../common/utils/ist-time.util';
import { PrismaService } from '../../prisma/prisma.service';

/** Severities that reach the committee at once; the rest wait in Admin → Security. */
const ALERT_SEVERITIES: ReadonlySet<IncidentSeverity> = new Set([
  IncidentSeverity.HIGH,
  IncidentSeverity.CRITICAL,
]);

/** "SUSPICIOUS_ACTIVITY" → "Suspicious activity". */
function words(value: string): string {
  const lower = value.toLowerCase().replace(/_/g, ' ');
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

@Injectable()
export class SecurityService {
  private readonly logger = new Logger(SecurityService.name);

  constructor(
    private prisma: PrismaService,
    private push: PushService,
  ) {}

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

  async reportIncident(societyId: string, reportedBy: string, dto: ReportIncidentDto) {
    const severity = dto.severity ?? IncidentSeverity.LOW;
    const incident = await this.prisma.securityIncident.create({
      data: {
        societyId,
        reportedBy,
        type: dto.type,
        description: dto.description,
        severity,
      },
    });
    if (ALERT_SEVERITIES.has(severity)) {
      // Never delays or fails the report: the incident is stored and listed
      // in Admin → Security whatever happens to the push.
      void this.alertAdmins(
        societyId,
        reportedBy,
        incident.id,
        dto.type,
        severity,
        dto.description,
      ).catch((err: unknown) =>
        this.logger.error(`Incident ${incident.id}: admin alert failed: ${String(err)}`),
      );
    }
    return incident;
  }

  /**
   * A HIGH or CRITICAL incident reaches this society's admins on the urgent
   * channel (not `critical`: it is serious, not an SOS, so quiet hours apply).
   */
  private async alertAdmins(
    societyId: string,
    reportedBy: string,
    incidentId: string,
    type: string,
    severity: IncidentSeverity,
    description: string,
  ): Promise<void> {
    const reporter = await this.prisma.user
      .findUnique({ where: { id: reportedBy }, select: { name: true } })
      .catch((err: unknown) => {
        this.logger.warn(`Incident ${incidentId}: reporter lookup failed: ${String(err)}`);
        return null;
      });
    const by = reporter?.name ? ` Reported by ${reporter.name}.` : '';
    const result = await this.push.sendToSociety(
      societyId,
      [UserRole.ADMIN, UserRole.BUILDING_ADMIN],
      {
        title: `${words(type)} reported (${words(severity)})`,
        body: `${description}${by} Open Admin → Security to respond.`,
        category: 'notices_urgent',
        collapseKey: `incident:${incidentId}`,
      },
      { type: 'SECURITY_INCIDENT', entityId: incidentId, incidentId, severity },
    );
    if (result.sent === 0) {
      this.logger.warn(
        `Incident ${incidentId} (${severity}) in society ${societyId} reached no admin phone (in-app only)`,
      );
    }
  }

  async updateIncident(id: string, societyId: string, dto: UpdateIncidentDto) {
    await requireOwnedById(
      () => this.prisma.securityIncident.findUnique({ where: { id } }),
      societyId,
      'Incident',
    );
    return this.prisma.securityIncident.update({
      where: { id },
      data: {
        ...(dto.status ? { status: dto.status } : {}),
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
    // One open round per guard. (Two taps racing can still both pass this
    // check; the app disables Start while the first is in flight.)
    const open = await this.prisma.securityRound.findFirst({
      where: { societyId, staffId: staff.id, status: 'IN_PROGRESS' },
    });
    if (open) {
      throw new ConflictException({
        code: 'ROUND_IN_PROGRESS',
        message: 'You already have a round in progress. Complete it first.',
      });
    }
    return this.prisma.securityRound.create({
      data: { societyId, staffId: staff.id, status: 'IN_PROGRESS' },
    });
  }

  /**
   * Close a round in progress. A guard closes only their own; an admin may
   * close any in their society (one left open by a guard who went home).
   */
  async completeRound(
    roundId: string,
    societyId: string,
    by: { sub: string; role: string },
    notes?: string,
  ) {
    const round = await requireOwnedById(
      () =>
        this.prisma.securityRound.findUnique({
          where: { id: roundId },
          include: { staff: { select: { userId: true } } },
        }),
      societyId,
      'Round',
    );
    if (by.role === UserRole.STAFF && round.staff?.userId !== by.sub) {
      throw new ForbiddenException({
        code: 'ROUND_NOT_YOURS',
        message: 'Only the guard who started this round can complete it.',
      });
    }
    if (round.status !== 'IN_PROGRESS') {
      throw new ConflictException({
        code: 'ROUND_NOT_IN_PROGRESS',
        message: 'This round is already finished.',
      });
    }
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
