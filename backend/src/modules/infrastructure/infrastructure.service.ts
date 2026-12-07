import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { IncidentSeverity, InfrastructureStatus } from '@prisma/client';

import { ReportIncidentDto, UpdateStatusDto, ResolveIncidentDto } from './dto/infrastructure.dto';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class InfrastructureService {
  private readonly logger = new Logger(InfrastructureService.name);
  constructor(private prisma: PrismaService) {}

  async getStatus(societyId: string) {
    return this.prisma.infrastructureItem.findMany({
      where: { societyId },
      include: {
        // Every open incident an item is likely to have: at three, a fourth
        // could never be seen, or resolved, from the admin console.
        incidents: { where: { resolvedAt: null }, orderBy: { createdAt: 'desc' }, take: 20 },
      },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * By id within the caller's society. The tenant extension does not scope a
   * lookup by id, so `findUnique({ where: { id } })` reached any society's.
   */
  async findOne(id: string, societyId: string) {
    const item = await this.prisma.infrastructureItem.findFirst({
      where: { id, societyId },
      include: { incidents: { orderBy: { createdAt: 'desc' } } },
    });
    if (!item) throw new NotFoundException('Infrastructure item not found');
    return item;
  }

  async reportIncident(userId: string, societyId: string, dto: ReportIncidentDto) {
    const item = await this.findOne(dto.itemId, societyId);
    const incident = await this.prisma.infraIncident.create({
      data: {
        itemId: dto.itemId,
        reportedBy: userId,
        title: dto.title?.trim() || null,
        description: dto.description,
        severity: dto.severity ?? IncidentSeverity.MEDIUM,
        photoUrl: dto.photoUrl,
      },
    });

    // A reported fault should be visible on the asset itself, not only buried
    // in the incidents tab. CRITICAL/HIGH faults flip the item out of
    // OPERATIONAL so the status board tells the truth at a glance.
    const severe =
      incident.severity === IncidentSeverity.CRITICAL ||
      incident.severity === IncidentSeverity.HIGH;
    if (severe && item.status === InfrastructureStatus.OPERATIONAL) {
      await this.prisma.infrastructureItem.update({
        where: { id: item.id },
        data: { status: InfrastructureStatus.FAULT, lastUpdatedBy: userId },
      });
    }

    return incident;
  }

  async updateStatus(id: string, societyId: string, userId: string, dto: UpdateStatusDto) {
    await this.findOne(id, societyId);
    return this.prisma.infrastructureItem.update({
      where: { id },
      data: { status: dto.status, lastUpdatedBy: userId },
    });
  }

  async resolveIncident(id: string, societyId: string, dto: ResolveIncidentDto, userId?: string) {
    const incident = await this.prisma.infraIncident.findFirst({
      where: { id, item: { societyId } },
    });
    if (!incident) throw new NotFoundException('Incident not found');
    if (incident.resolvedAt) return incident; // idempotent
    const resolved = await this.prisma.infraIncident.update({
      where: { id },
      data: {
        resolution: dto.resolution?.trim() || 'Resolved by admin',
        resolvedAt: new Date(),
        resolvedBy: userId ?? null,
      },
    });

    // Last open incident cleared -> the asset is operational again.
    const stillOpen = await this.prisma.infraIncident.count({
      where: { itemId: incident.itemId, resolvedAt: null },
    });
    if (stillOpen === 0) {
      await this.prisma.infrastructureItem
        .update({
          where: { id: incident.itemId },
          data: {
            status: InfrastructureStatus.OPERATIONAL,
            ...(userId ? { lastUpdatedBy: userId } : {}),
          },
        })
        .catch((err: Error) =>
          // The incident is resolved either way; only the board lags.
          this.logger.warn(`Item ${incident.itemId} not set operational: ${err.message}`),
        );
    }

    return resolved;
  }
}
