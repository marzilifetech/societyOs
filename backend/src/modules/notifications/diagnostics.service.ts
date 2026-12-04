import { Injectable } from '@nestjs/common';

import { classifyToken } from '../../common/notification/apns.sender';
import { PushService } from '../../common/notification/push.service';
import { PrismaService } from '../../prisma/prisma.service';

const DAY_MS = 24 * 3_600_000;

/**
 * What a user — or a society admin — can see about push delivery.
 *
 * Before this, "why didn't I get the notification?" could only be answered
 * from server logs. Tokens are credentials, so only the last six characters
 * are ever returned. Society views filter by society explicitly: Device has
 * no societyId column, so the tenant extension cannot scope it.
 */
@Injectable()
export class NotificationsDiagnosticsService {
  constructor(
    private prisma: PrismaService,
    private push: PushService,
  ) {}

  /** My phones, my last 20 notifications with their delivery outcome, and provider status. */
  async forUser(userId: string) {
    const [devices, recent] = await Promise.all([
      this.prisma.device.findMany({
        where: { userId },
        select: { token: true, platform: true, appType: true, lastSeenAt: true },
        orderBy: { lastSeenAt: 'desc' },
      }),
      this.prisma.notificationLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          title: true,
          category: true,
          status: true,
          error: true,
          createdAt: true,
          sentAt: true,
        },
      }),
    ]);
    return {
      devices: devices.map((d) => ({
        tokenSuffix: d.token.slice(-6),
        platform: d.platform,
        provider: classifyToken(d.token),
        appType: d.appType,
        lastSeenAt: d.lastSeenAt,
      })),
      recent,
      providers: this.push.providerStatus(),
    };
  }

  /** Send a real push to each of my phones and report each result. */
  testForUser(userId: string) {
    return this.push.testUserDevices(userId);
  }

  /**
   * One society's push health: phones registered per platform/app, active
   * people with no phone at all (they get in-app only), and the last day's
   * delivery outcomes and most common failure reasons.
   */
  async forSociety(societyId: string) {
    const since = new Date(Date.now() - DAY_MS);
    const [devices, withoutDevice, statuses, errors] = await Promise.all([
      this.prisma.device.groupBy({
        by: ['platform', 'appType'],
        where: { user: { societyId } },
        _count: { _all: true },
      }),
      this.prisma.user.groupBy({
        by: ['role'],
        where: { societyId, status: 'ACTIVE', devices: { none: {} }, fcmToken: null },
        _count: { _all: true },
      }),
      this.prisma.notificationLog.groupBy({
        by: ['status'],
        where: { societyId, userId: { not: null }, createdAt: { gte: since } },
        _count: { _all: true },
      }),
      this.prisma.notificationLog.groupBy({
        by: ['error'],
        where: {
          societyId,
          userId: { not: null },
          createdAt: { gte: since },
          error: { not: null },
        },
        _count: { _all: true },
        orderBy: { _count: { error: 'desc' } },
        take: 5,
      }),
    ]);
    return {
      providers: this.push.providerStatus(),
      devices: devices.map((d) => ({
        platform: d.platform,
        appType: d.appType,
        count: d._count._all,
      })),
      peopleWithoutPhone: withoutDevice.map((u) => ({ role: u.role, count: u._count._all })),
      last24h: {
        byStatus: statuses.map((s) => ({ status: s.status, count: s._count._all })),
        topErrors: errors.map((e) => ({ error: e.error, count: e._count._all })),
      },
    };
  }
}
