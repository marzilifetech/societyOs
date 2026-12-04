/**
 * The inbox shows every notification sent to the user, whatever happened to
 * the push.
 *
 * It used to list only SENT and DEFERRED rows. A push that failed (every iOS
 * push before APNs was wired, any FCM outage) was logged FAILED — so the
 * message vanished from the phone AND from the app. Delivery status is for
 * diagnosis; it must never decide visibility. SKIPPED stays out: those are
 * categories the resident muted.
 */

import { InboxService } from './inbox.service';

function prisma() {
  return {
    notificationLog: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
  };
}

describe('InboxService', () => {
  it('lists failed and queued notifications alongside sent ones', async () => {
    const p = prisma();
    await new InboxService(p as any).list('u1');
    const { where } = p.notificationLog.findMany.mock.calls[0][0];
    expect(where.userId).toBe('u1');
    expect(where.status.in).toEqual(
      expect.arrayContaining(['SENT', 'DEFERRED', 'FAILED', 'QUEUED']),
    );
    expect(where.status.in).not.toContain('SKIPPED');
  });

  it('counts them in the unread badge too', async () => {
    const p = prisma();
    await new InboxService(p as any).unreadCount('u1');
    const { where } = p.notificationLog.count.mock.calls[0][0];
    expect(where.status.in).toEqual(
      expect.arrayContaining(['SENT', 'DEFERRED', 'FAILED', 'QUEUED']),
    );
    expect(where.readAt).toBeNull();
  });
});
