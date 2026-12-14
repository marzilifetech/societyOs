import { Injectable, Logger, NotFoundException, ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';

import { type LogPackageDto, type PackageStatusFilter } from './dto/package.dto';
import { PackageGateway } from './package.gateway';
import { PushService } from '../../common/notification/push.service';
import { requireResidentByUserId } from '../../common/utils/resident-context';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PackageService {
  private readonly logger = new Logger(PackageService.name);
  constructor(
    private prisma: PrismaService,
    private packageGateway: PackageGateway,
    private push: PushService,
  ) {}

  async logArrival(guardUserId: string, societyId: string, dto: LogPackageDto) {
    const resident = await this.prisma.resident.findUnique({
      where: { id: dto.residentId },
      include: { flat: true },
    });
    if (!resident) {
      throw new NotFoundException({ code: 'RESIDENT_NOT_FOUND', message: 'Resident not found' });
    }
    if (resident.flat.societyId !== societyId) {
      throw new ForbiddenException({
        code: 'RESIDENT_SOCIETY_MISMATCH',
        message: 'Resident does not belong to this society',
      });
    }

    const pkg = await this.prisma.package.create({
      data: {
        residentId: dto.residentId,
        societyId,
        courierName: dto.courierName,
        trackingNumber: dto.trackingNumber,
        description: dto.description,
        photoUrl: dto.photoUrl,
      },
    });

    this.packageGateway.emitPackageArrived(pkg.residentId, {
      packageId: pkg.id,
      courierName: pkg.courierName,
      trackingNumber: pkg.trackingNumber ?? null,
      arrivedAt: pkg.arrivedAt.toISOString(),
    });

    if (resident.userId) {
      void this.push
        .send(
          resident.userId,
          {
            title: 'Parcel arrived',
            body: 'A parcel has arrived for you at the gate.',
            category: 'deliveries',
            collapseKey: `package:${pkg.id}`,
          },
          // No `entityId`: installed apps route a 'deliveries' push that has
          // one to the visitor-approval screen, which knows nothing of parcels.
          { type: 'PACKAGE_ARRIVED', packageId: pkg.id },
        )
        .catch((err) => {
          this.logger.warn(`package arrived push failed id=${pkg.id}: ${(err as Error).message}`);
        });
    }

    return pkg;
  }

  async findByResident(userId: string, societyId: string, page = 1, limit = 20) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    if (resident.flat.societyId !== societyId) {
      throw new ForbiddenException({
        code: 'RESIDENT_SOCIETY_MISMATCH',
        message: 'Resident does not belong to this society',
      });
    }
    const take = Math.min(limit, 100);
    const skip = (page - 1) * take;
    const where = { residentId: resident.id, societyId };
    const [data, total] = await Promise.all([
      this.prisma.package.findMany({
        where,
        select: {
          id: true,
          courierName: true,
          trackingNumber: true,
          description: true,
          photoUrl: true,
          arrivedAt: true,
          collectedAt: true,
          status: true,
          createdAt: true,
        },
        orderBy: { arrivedAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.package.count({ where }),
    ]);
    // `courier` is the name the resident app shows as the card title.
    return {
      data: data.map((p) => ({ ...p, courier: p.courierName })),
      meta: { total, page, limit: take, totalPages: Math.ceil(total / take) },
    };
  }

  async findBySociety(societyId: string, page = 1, limit = 20, status?: PackageStatusFilter) {
    const take = Math.min(limit, 100);
    const skip = (page - 1) * take;
    const where = status ? { societyId, status } : { societyId };
    const [data, total] = await Promise.all([
      this.prisma.package.findMany({
        where,
        select: {
          id: true,
          courierName: true,
          trackingNumber: true,
          description: true,
          photoUrl: true,
          arrivedAt: true,
          collectedAt: true,
          status: true,
          createdAt: true,
          resident: {
            select: {
              id: true,
              user: { select: { id: true, name: true, phone: true } },
              flat: { select: { id: true, block: true, number: true, floor: true } },
            },
          },
        },
        orderBy: { arrivedAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.package.count({ where }),
    ]);
    return { data, meta: { total, page, limit: take, totalPages: Math.ceil(total / take) } };
  }

  /**
   * `by` is who is handing it over. Staff and admins may hand over any parcel
   * in their society; a resident only their own (the route lets RESIDENT in so
   * a resident can say "I have it", which let one mark a neighbour's parcel).
   */
  async markCollected(packageId: string, societyId: string, by: { sub: string; role: string }) {
    const pkg = await this.prisma.package.findUnique({
      where: { id: packageId },
      include: { resident: { select: { userId: true } } },
    });
    if (!pkg)
      throw new NotFoundException({ code: 'PACKAGE_NOT_FOUND', message: 'Package not found' });
    if (pkg.societyId !== societyId) {
      throw new ForbiddenException({
        code: 'PACKAGE_SOCIETY_MISMATCH',
        message: 'Package belongs to another society',
      });
    }
    if (by.role === UserRole.RESIDENT && pkg.resident?.userId !== by.sub) {
      throw new ForbiddenException({
        code: 'PACKAGE_NOT_YOURS',
        message: 'Only the resident it is for can mark this parcel collected.',
      });
    }
    // A second tap (or a guard and the resident both pressing) must not
    // restamp the time or tell the resident twice.
    if (pkg.status === 'COLLECTED') return pkg;

    const updated = await this.prisma.package.update({
      where: { id: packageId },
      data: { status: 'COLLECTED', collectedAt: new Date() },
      include: { resident: { select: { userId: true } } },
    });

    if (updated.resident?.userId) {
      void this.push
        .send(
          updated.resident.userId,
          {
            title: 'Parcel collected',
            body: 'Your parcel has been marked as collected.',
            category: 'deliveries',
            collapseKey: `package:${updated.id}`,
          },
          { type: 'PACKAGE_COLLECTED', entityId: updated.id, packageId: updated.id },
        )
        .catch((err) => {
          this.logger.warn(
            `package collected push failed id=${updated.id}: ${(err as Error).message}`,
          );
        });
    }

    return updated;
  }
}
