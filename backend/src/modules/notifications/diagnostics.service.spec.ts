/**
 * Push diagnostics: what a user (or a society admin) can see about delivery.
 *
 * There was no way to answer "why didn't I get the notification?" without
 * server logs. These views show registered phones (never the full token —
 * it is a credential), the recent delivery outcomes with their reasons, and
 * whether each provider is configured. The society view is scoped explicitly:
 * Device has no societyId column, so the tenant extension cannot do it.
 */

import { NotificationsDiagnosticsService } from './diagnostics.service';

const IOS = 'ab'.repeat(32);

function setup() {
  const prisma = {
    device: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { token: IOS, platform: 'ios', appType: 'staff', lastSeenAt: new Date('2026-12-01') },
        ]),
      groupBy: jest.fn().mockResolvedValue([]),
    },
    notificationLog: {
      findMany: jest.fn().mockResolvedValue([]),
      groupBy: jest.fn().mockResolvedValue([]),
    },
    user: { groupBy: jest.fn().mockResolvedValue([]) },
  };
  const push = {
    providerStatus: jest.fn().mockReturnValue({ fcm: 'up', apns: 'not_configured' }),
    testUserDevices: jest.fn().mockResolvedValue({ devices: [] }),
  };
  return { prisma, push, svc: new NotificationsDiagnosticsService(prisma as any, push as any) };
}

describe('NotificationsDiagnosticsService', () => {
  it("shows the user's own phones by token suffix only, recent outcomes, and provider status", async () => {
    const { prisma, svc } = setup();
    const out = await svc.forUser('u1');

    expect(out.devices).toEqual([
      expect.objectContaining({
        tokenSuffix: IOS.slice(-6),
        platform: 'ios',
        provider: 'apns',
        appType: 'staff',
      }),
    ]);
    expect(JSON.stringify(out)).not.toContain(IOS);
    expect(prisma.device.findMany.mock.calls[0][0].where).toEqual({ userId: 'u1' });
    const logs = prisma.notificationLog.findMany.mock.calls[0][0];
    expect(logs.where).toEqual({ userId: 'u1' });
    expect(logs.take).toBe(20);
    expect(logs.select).toEqual(expect.objectContaining({ status: true, error: true }));
    expect(out.providers).toEqual({ fcm: 'up', apns: 'not_configured' });
  });

  it("scopes every society-health query to the admin's society", async () => {
    const { prisma, svc } = setup();
    await svc.forSociety('soc-1');

    expect(prisma.device.groupBy.mock.calls[0][0].where).toEqual({ user: { societyId: 'soc-1' } });
    expect(prisma.user.groupBy.mock.calls[0][0].where).toEqual(
      expect.objectContaining({ societyId: 'soc-1', devices: { none: {} }, fcmToken: null }),
    );
    for (const [args] of prisma.notificationLog.groupBy.mock.calls) {
      expect(args.where.societyId).toBe('soc-1');
      expect(args.where.createdAt.gte).toBeInstanceOf(Date);
    }
  });
});
