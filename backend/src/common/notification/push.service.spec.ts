import { PushService, PushNotification, isDeadTokenError, clampForPush } from './push.service';

// --- firebase-admin mock --------------------------------------------------
// admin.apps.length truthy => PushService marks itself initialized in the ctor.
const mockSendEachForMulticast = jest.fn();
const mockSend = jest.fn();

jest.mock('firebase-admin', () => ({
  apps: [{}], // truthy length => initialized = true, no real init attempted
  credential: { cert: jest.fn() },
  initializeApp: jest.fn(),
  messaging: () => ({
    sendEachForMulticast: mockSendEachForMulticast,
    send: mockSend,
  }),
}));

// --- helpers --------------------------------------------------------------
function makePrisma() {
  return {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      findMany: jest.fn().mockResolvedValue([]),
    },
    device: {
      findMany: jest.fn().mockResolvedValue([]),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    notificationPreference: {
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
    },
    notificationLog: {
      create: jest.fn().mockResolvedValue({ id: 'log-1' }),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
      update: jest.fn().mockResolvedValue({ id: 'log-1' }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      delete: jest.fn().mockResolvedValue({}),
      count: jest.fn().mockResolvedValue(0),
      groupBy: jest.fn().mockResolvedValue([]),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
}

function makeConfig(): any {
  return { get: jest.fn().mockReturnValue(undefined) };
}

const okResponse = (count: number) => ({
  successCount: count,
  failureCount: 0,
  responses: Array.from({ length: count }, () => ({ success: true })),
});

function makeService(prisma: any) {
  const svc = new PushService(makeConfig(), prisma as any);
  return svc;
}

const baseNotification: PushNotification = {
  title: 'Hello',
  body: 'World',
  category: 'complaints', // mutable category
};

describe('PushService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSendEachForMulticast.mockResolvedValue(okResponse(1));
  });

  it('skips send when opted-out via a NotificationPreference row on a mutable category', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.notificationPreference.findUnique.mockResolvedValue({ enabled: false });

    const svc = makeService(prisma);
    const res = await (svc as any).sendNow('u1', baseNotification, undefined);

    expect(res).toEqual({ ok: false, reason: 'opted_out' });
    expect(mockSendEachForMulticast).not.toHaveBeenCalled();
    expect(prisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'SKIPPED' }) }),
    );
  });

  it('still sends for a force-on category even when a disabled preference row exists', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.notificationPreference.findUnique.mockResolvedValue({ enabled: false });
    prisma.device.findMany.mockResolvedValue([{ token: 'tok-sos' }]);

    const svc = makeService(prisma);
    const res = await (svc as any).sendNow(
      'u1',
      { title: 'SOS', body: 'Help', category: 'emergency_sos' },
      undefined,
    );

    expect(res).toEqual({ ok: true });
    // force-on => preference table should not even be consulted
    expect(prisma.notificationPreference.findUnique).not.toHaveBeenCalled();
    expect(mockSendEachForMulticast).toHaveBeenCalledTimes(1);
  });

  it('critical:true bypasses opt-out', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.notificationPreference.findUnique.mockResolvedValue({ enabled: false });
    prisma.device.findMany.mockResolvedValue([{ token: 'tok-1' }]);

    const svc = makeService(prisma);
    const res = await (svc as any).sendNow(
      'u1',
      { title: 'Crit', body: 'now', category: 'complaints', critical: true },
      undefined,
    );

    expect(res).toEqual({ ok: true });
    expect(prisma.notificationPreference.findUnique).not.toHaveBeenCalled();
    expect(mockSendEachForMulticast).toHaveBeenCalledTimes(1);
  });

  it('multicasts to every Device token for the user', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000', fcmToken: null });
    prisma.device.findMany.mockResolvedValue([{ token: 'tok-a' }, { token: 'tok-b' }]);
    mockSendEachForMulticast.mockResolvedValue(okResponse(2));

    const svc = makeService(prisma);
    const res = await (svc as any).sendNow('u1', baseNotification, undefined);

    expect(res).toEqual({ ok: true });
    const arg = mockSendEachForMulticast.mock.calls[0][0];
    expect(arg.tokens).toEqual(['tok-a', 'tok-b']);
  });

  it('de-dupes device tokens with the legacy fcmToken', async () => {
    const prisma = makePrisma();
    // user.findUnique is called for: the sendNow lookup (phone), the legacy
    // prefs fallback (notificationPrefs), and resolveTokens (fcmToken).
    prisma.user.findUnique.mockImplementation(({ select }: any) => {
      if (select?.fcmToken) return Promise.resolve({ fcmToken: 'tok-a' });
      if (select?.notificationPrefs) return Promise.resolve({ notificationPrefs: {} });
      return Promise.resolve({ id: 'u1', phone: '+910000000000' });
    });
    prisma.device.findMany.mockResolvedValue([{ token: 'tok-a' }, { token: 'tok-c' }]);
    mockSendEachForMulticast.mockResolvedValue(okResponse(2));

    const svc = makeService(prisma);
    await (svc as any).sendNow('u1', baseNotification, undefined);

    const arg = mockSendEachForMulticast.mock.calls[0][0];
    expect(arg.tokens).toEqual(['tok-a', 'tok-c']);
  });

  it('cleans up invalid Device tokens from a failed multicast response', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.device.findMany.mockResolvedValue([{ token: 'good' }, { token: 'dead' }]);
    mockSendEachForMulticast.mockResolvedValue({
      successCount: 1,
      failureCount: 1,
      responses: [
        { success: true },
        {
          success: false,
          error: { errorInfo: { code: 'messaging/registration-token-not-registered' } },
        },
      ],
    });

    const svc = makeService(prisma);
    const res = await (svc as any).sendNow('u1', baseNotification, undefined);

    expect(res).toEqual({ ok: true });
    expect(prisma.device.deleteMany).toHaveBeenCalledWith({
      where: { token: { in: ['dead'] } },
    });
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { fcmToken: { in: ['dead'] } },
      data: { fcmToken: null },
    });
  });

  it('returns all_failed when no token succeeds', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.device.findMany.mockResolvedValue([{ token: 'tok' }]);
    mockSendEachForMulticast.mockResolvedValue({
      successCount: 0,
      failureCount: 1,
      responses: [{ success: false, error: { message: 'internal' } }],
    });

    const svc = makeService(prisma);
    const res = await (svc as any).sendNow('u1', baseNotification, undefined);

    expect(res).toEqual({ ok: false, reason: 'all_failed' });
    expect(prisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED' }) }),
    );
  });

  // A missing device token must NOT discard the message. It previously did —
  // no push AND no inbox row — so e.g. a maintenance reminder to a resident
  // who never enabled push simply never existed anywhere.
  it('still writes the in-app inbox row when the user has no devices or fcmToken', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.device.findMany.mockResolvedValue([]);

    const svc = makeService(prisma);
    const res = await (svc as any).sendNow('u1', baseNotification, undefined);

    expect(res).toEqual({ ok: false, reason: 'no_token', deliveredInApp: true });
    expect(mockSendEachForMulticast).not.toHaveBeenCalled();
    expect(prisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: 'u1', status: 'SENT' }),
      }),
    );
  });

  it('builds a simple message with android notification.imageUrl when imageUrl is provided', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.device.findMany.mockResolvedValue([{ token: 'tok' }]);

    const svc = makeService(prisma);
    await (svc as any).sendNow(
      'u1',
      { ...baseNotification, imageUrl: 'https://cdn/x.jpg' },
      undefined,
    );

    const arg = mockSendEachForMulticast.mock.calls[0][0];
    expect(arg.notification).toEqual({ title: 'Hello', body: 'World' });
    expect(arg.android.notification.imageUrl).toBe('https://cdn/x.jpg');
  });

  it('builds a data-only message with serialized actions and no top-level notification block', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.device.findMany.mockResolvedValue([{ token: 'tok' }]);

    const actions = [
      { id: 'approve', title: 'Approve' },
      { id: 'reject', title: 'Reject', destructive: true },
    ];
    const svc = makeService(prisma);
    await (svc as any).sendNow('u1', { ...baseNotification, actions }, { type: 'VISITOR' });

    const arg = mockSendEachForMulticast.mock.calls[0][0];
    expect(arg.notification).toBeUndefined();
    expect(arg.data.title).toBe('Hello');
    expect(arg.data.body).toBe('World');
    expect(JSON.parse(arg.data.actions)).toEqual(actions);
    // Background/killed Android relies on the tray notification block — the
    // data payload alone is invisible until next app-open.
    expect(arg.android.notification).toEqual(
      expect.objectContaining({ channelId: 'system', title: 'Hello', body: 'World' }),
    );
    expect(arg.apns.payload.aps['content-available']).toBe(1);
    expect(arg.apns.payload.aps['mutable-content']).toBe(1);
    expect(arg.apns.payload.aps.category).toBe('complaints');
  });

  it('routes via the registry channelId with a 30-min TTL for a gate approval prompt', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.device.findMany.mockResolvedValue([{ token: 'tok' }]);

    const svc = makeService(prisma);
    await (svc as any).sendNow(
      'u1',
      {
        title: 'Guest',
        body: 'At gate',
        category: 'visitors_gate',
        actions: [{ id: 'APPROVE', title: 'Approve' }],
      },
      undefined,
    );

    const arg = mockSendEachForMulticast.mock.calls[0][0];
    expect(arg.android.notification.channelId).toBe('approvals');
    // Android group rides in data (FCM v1 has no android.notification.group);
    // it mirrors the iOS thread-id — both = channel bucket.
    expect(arg.data.group).toBe('approvals');
    expect(arg.android.ttl).toBe(30 * 60 * 1000);
    expect(arg.apns.headers['apns-expiration']).toBeDefined();
    expect(arg.apns.payload.aps['thread-id']).toBe('approvals');
  });

  it('does NOT expire informational pushes on the approvals channel (task, outcome, parcel)', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.device.findMany.mockResolvedValue([{ token: 'tok' }]);

    const svc = makeService(prisma);
    await (svc as any).sendNow(
      'u1',
      {
        title: 'New task',
        body: 'Plumbing',
        category: 'staff_tasks',
        actions: [{ id: 'ACCEPT', title: 'Accept' }],
      },
      undefined,
    );
    await (svc as any).sendNow(
      'u1',
      { title: 'Parcel', body: 'At gate', category: 'deliveries' },
      undefined,
    );

    for (const [arg] of mockSendEachForMulticast.mock.calls) {
      expect(arg.android.ttl).toBeUndefined();
      expect(arg.apns.headers?.['apns-expiration']).toBeUndefined();
    }
  });

  it('sets aps.badge + android notificationCount to unread count + 1', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.device.findMany.mockResolvedValue([{ token: 'tok' }]);
    prisma.notificationLog.count.mockResolvedValue(4);

    const svc = makeService(prisma);
    await (svc as any).sendNow('u1', baseNotification, undefined);

    const arg = mockSendEachForMulticast.mock.calls[0][0];
    expect(arg.apns.payload.aps.badge).toBe(5);
    expect(arg.android.notification.notificationCount).toBe(5);
  });

  it('persists NotificationLog.type = category key for inbox deep links', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.device.findMany.mockResolvedValue([{ token: 'tok' }]);

    const svc = makeService(prisma);
    await (svc as any).sendNow(
      'u1',
      { title: 'Guest', body: 'At gate', category: 'visitors_gate' },
      { type: 'VISITOR_APPROVAL_REQUEST' },
    );

    expect(prisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'visitors_gate', status: 'SENT' }),
      }),
    );
  });

  it('falls back to data.type for NotificationLog.type when no category is set', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.device.findMany.mockResolvedValue([{ token: 'tok' }]);

    const svc = makeService(prisma);
    await (svc as any).sendNow(
      'u1',
      { title: 'Legacy', body: 'payload' },
      { type: 'RESIDENT_APPROVED' },
    );

    expect(prisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'RESIDENT_APPROVED' }),
      }),
    );
  });

  it('de-duplicates with the notification tag + apns-collapse-id, never android.collapseKey', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.device.findMany.mockResolvedValue([{ token: 'tok' }]);

    const svc = makeService(prisma);
    await (svc as any).sendNow('u1', { ...baseNotification, collapseKey: 'visitor-42' }, undefined);
    await (svc as any).sendNow(
      'u1',
      { ...baseNotification, collapseKey: 'task-7', actions: [{ id: 'ACCEPT', title: 'Accept' }] },
      undefined,
    );

    const [[simple], [dataOnly]] = mockSendEachForMulticast.mock.calls;
    // FCM keeps only 4 collapse keys per offline device; per-record keys made
    // it drop pushes.
    expect(simple.android.collapseKey).toBeUndefined();
    expect(simple.android.notification.tag).toBe('visitor-42');
    expect(simple.apns.headers['apns-collapse-id']).toBe('visitor-42');
    expect(dataOnly.android.collapseKey).toBeUndefined();
    expect(dataOnly.android.notification.tag).toBe('task-7');
  });

  it('never lets a category mute suppress a push that asks for a decision', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
    prisma.device.findMany.mockResolvedValue([{ token: 'tok' }]);
    prisma.notificationPreference.findUnique.mockResolvedValue({ enabled: false });

    const svc = makeService(prisma);
    const muted = await (svc as any).sendNow(
      'u1',
      { title: 'Guest', body: 'x', category: 'visitors_gate' },
      undefined,
    );
    expect(muted).toEqual({ ok: false, reason: 'opted_out' });

    const prompt = await (svc as any).sendNow(
      'u1',
      {
        title: 'Guest',
        body: 'x',
        category: 'visitors_gate',
        actions: [{ id: 'APPROVE', title: 'Approve' }],
      },
      undefined,
    );
    expect(prompt).toEqual({ ok: true });
  });

  it('returns user_not_found early', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue(null);

    const svc = makeService(prisma);
    const res = await (svc as any).sendNow('nope', baseNotification, undefined);

    expect(res).toEqual({ ok: false, reason: 'user_not_found' });
  });

  describe('sendToSocietyNow', () => {
    it('sends per-recipient (small fan-out) with badges and writes per-user inbox rows', async () => {
      const prisma = makePrisma();
      // Batched impl selects id + fcmToken + notificationPrefs in one query.
      prisma.user.findMany.mockResolvedValue([
        { id: 'u1', fcmToken: null, notificationPrefs: {} },
        { id: 'u2', fcmToken: 'legacy', notificationPrefs: {} },
      ]);
      // No stored category prefs => registry defaults (complaints is on).
      prisma.notificationPreference.findMany.mockResolvedValue([]);
      // One device query for all eligible recipients (userId + token).
      prisma.device.findMany.mockResolvedValue([
        { userId: 'u1', token: 't1' },
        { userId: 'u1', token: 't2' },
      ]);
      // u1 has 2 unread already; u2 none.
      prisma.notificationLog.groupBy.mockResolvedValue([{ userId: 'u1', _count: { _all: 2 } }]);
      mockSendEachForMulticast
        .mockResolvedValueOnce(okResponse(2))
        .mockResolvedValueOnce(okResponse(1));

      const svc = makeService(prisma);
      const res = await (svc as any).sendToSocietyNow('soc1', null, baseNotification, undefined);

      // device.findMany called exactly once (no N+1), with all eligible ids.
      expect(prisma.device.findMany).toHaveBeenCalledTimes(1);
      // ≤200 recipients → one message per recipient, each with its own badge.
      expect(mockSendEachForMulticast).toHaveBeenCalledTimes(2);
      const [msg1, msg2] = mockSendEachForMulticast.mock.calls.map((c) => c[0]);
      expect(msg1.tokens).toEqual(['t1', 't2']);
      expect(msg1.apns.payload.aps.badge).toBe(3); // 2 unread + this push
      expect(msg2.tokens).toEqual(['legacy']);
      expect(msg2.apns.payload.aps.badge).toBe(1);
      expect(res).toEqual({ sent: 3, failed: 0, cleaned: 0 });
      // Per-recipient inbox rows (the userId=null summary row is invisible
      // to the inbox query).
      expect(prisma.notificationLog.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({
            userId: 'u1',
            societyId: 'soc1',
            type: 'complaints',
            status: 'SENT',
          }),
          expect.objectContaining({
            userId: 'u2',
            societyId: 'soc1',
            type: 'complaints',
            status: 'SENT',
          }),
        ]),
      });
      // Society-level audit summary row still written.
      expect(prisma.notificationLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'SENT', societyId: 'soc1', userId: null }),
        }),
      );
    });

    it('excludes users opted out via the preference table', async () => {
      const prisma = makePrisma();
      prisma.user.findMany.mockResolvedValue([
        { id: 'u1', fcmToken: null, notificationPrefs: {} },
        { id: 'u2', fcmToken: null, notificationPrefs: {} },
      ]);
      // u2 muted 'complaints' => only u1 eligible.
      prisma.notificationPreference.findMany.mockResolvedValue([{ userId: 'u2', enabled: false }]);
      prisma.device.findMany.mockResolvedValue([{ userId: 'u1', token: 't1' }]);
      mockSendEachForMulticast.mockResolvedValue(okResponse(1));

      const svc = makeService(prisma);
      await (svc as any).sendToSocietyNow('soc1', null, baseNotification, undefined);

      // device query scoped to eligible ids only (u1)
      const devArg = prisma.device.findMany.mock.calls[0][0];
      expect(devArg.where.userId.in).toEqual(['u1']);
    });

    // This test used to pin the bug: with nobody holding a device token the
    // broadcast returned early and wrote NO inbox rows, so a notice or an SOS
    // to staff without push simply did not exist for them.
    it('still writes an inbox row for every recipient when nobody has a device', async () => {
      const prisma = makePrisma();
      prisma.user.findMany.mockResolvedValue([{ id: 'u1', fcmToken: null, notificationPrefs: {} }]);
      prisma.notificationPreference.findMany.mockResolvedValue([]);
      prisma.device.findMany.mockResolvedValue([]);

      const svc = makeService(prisma);
      const res = await (svc as any).sendToSocietyNow('soc1', null, baseNotification, undefined);

      expect(res).toEqual({ sent: 0, failed: 0, cleaned: 0 });
      expect(mockSendEachForMulticast).not.toHaveBeenCalled();
      expect(prisma.notificationLog.createMany).toHaveBeenCalledWith({
        data: [expect.objectContaining({ userId: 'u1', status: 'SENT', error: 'no_device' })],
      });
    });

    it('still writes inbox rows when no push provider is configured', async () => {
      const prisma = makePrisma();
      prisma.user.findMany.mockResolvedValue([
        { id: 'u1', fcmToken: 'cXyz:APA91bAndroid', notificationPrefs: {} },
      ]);
      prisma.device.findMany.mockResolvedValue([]);
      const svc = new PushService(makeConfig(), prisma as any, null);
      (svc as any).initialized = false;

      await svc.sendToSociety('soc1', null, { title: 'SOS', body: 'Help', critical: true });

      expect(mockSendEachForMulticast).not.toHaveBeenCalled();
      expect(prisma.notificationLog.createMany).toHaveBeenCalledWith({
        data: [
          expect.objectContaining({
            userId: 'u1',
            status: 'SENT',
            error: 'provider_not_configured',
          }),
        ],
      });
    });

    it('marks only the recipients without a phone as in-app only', async () => {
      const prisma = makePrisma();
      prisma.user.findMany.mockResolvedValue([
        { id: 'u1', fcmToken: null, notificationPrefs: {} },
        { id: 'u2', fcmToken: null, notificationPrefs: {} },
      ]);
      prisma.device.findMany.mockResolvedValue([
        { userId: 'u1', token: 't1', appType: 'resident' },
      ]);
      mockSendEachForMulticast.mockResolvedValue(okResponse(1));

      await (makeService(prisma) as any).sendToSocietyNow(
        'soc1',
        null,
        baseNotification,
        undefined,
      );

      const rows = prisma.notificationLog.createMany.mock.calls.flatMap((c: any[]) => c[0].data);
      expect(rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ userId: 'u1', status: 'SENT', error: null }),
          expect.objectContaining({ userId: 'u2', status: 'SENT', error: 'no_device' }),
        ]),
      );
    });
  });

  describe('quiet-hours deferral', () => {
    // 23:30 IST — squarely inside quiet hours (22:00–07:00).
    const QUIET_NOW = new Date('2026-07-06T23:30:00+05:30');

    afterEach(() => {
      jest.useRealTimers();
    });

    it('writes a DEFERRED log row and threads its id into the queued job', async () => {
      jest.useFakeTimers({ now: QUIET_NOW });
      const prisma = makePrisma();
      const svc = makeService(prisma);
      const add = jest.fn().mockResolvedValue({});
      (svc as any).deferQueue = { add };

      const queued = await (svc as any).enqueueDeferred({
        kind: 'user',
        userId: 'u1',
        notification: baseNotification,
        data: { type: 'COMPLAINT_UPDATE' },
      });

      expect(queued).toBe(true);
      expect(prisma.notificationLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'u1',
            status: 'DEFERRED',
            type: 'complaints',
          }),
        }),
      );
      const [name, job, opts] = add.mock.calls[0];
      expect(name).toBe('deliver');
      expect(job).toEqual(expect.objectContaining({ kind: 'user', userId: 'u1', logId: 'log-1' }));
      expect(opts.delay).toBeGreaterThan(0);
    });

    it('sends immediately (does not drop) when the queue is down during quiet hours', async () => {
      jest.useFakeTimers({ now: QUIET_NOW });
      const prisma = makePrisma();
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
      prisma.device.findMany.mockResolvedValue([{ token: 'tok' }]);

      const svc = makeService(prisma);
      (svc as any).deferQueue = {
        add: jest.fn().mockRejectedValue(new Error('redis down')),
      };

      const res = await svc.send('u1', baseNotification, undefined);

      // Losing a notification is worse than a late-night buzz: when the defer
      // queue is unavailable we fall through to an immediate send.
      expect(res.ok).toBe(true);
      expect(mockSendEachForMulticast).toHaveBeenCalled();
    });

    it('sends immediately during quiet hours when no queue is configured', async () => {
      jest.useFakeTimers({ now: QUIET_NOW });
      const prisma = makePrisma();
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
      prisma.device.findMany.mockResolvedValue([{ token: 'tok' }]);

      const svc = makeService(prisma); // onModuleInit never ran => deferQueue null

      const res = await svc.send('u1', baseNotification, undefined);

      expect(res.ok).toBe(true);
      expect(mockSendEachForMulticast).toHaveBeenCalled();
    });

    it('delivers a task assignment at night instead of holding it until 07:00', async () => {
      jest.useFakeTimers({ now: QUIET_NOW });
      const prisma = makePrisma();
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
      prisma.device.findMany.mockResolvedValue([{ token: 'tok' }]);
      const svc = makeService(prisma);
      const add = jest.fn().mockResolvedValue({});
      (svc as any).deferQueue = { add };

      const res = await svc.send('u1', {
        title: 'New task assigned',
        body: 'Plumbing',
        category: 'staff_tasks',
        actions: [{ id: 'ACCEPT', title: 'Accept' }],
      });

      expect(add).not.toHaveBeenCalled();
      expect(res.ok).toBe(true);
      expect(mockSendEachForMulticast).toHaveBeenCalled();
    });

    it('does not hang when the defer queue never answers (Redis down)', async () => {
      jest.useFakeTimers({ now: QUIET_NOW });
      const prisma = makePrisma();
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+910000000000' });
      prisma.device.findMany.mockResolvedValue([{ token: 'tok' }]);
      const svc = makeService(prisma);
      (svc as any).deferQueue = { add: jest.fn(() => new Promise(() => {})) };

      const pending = svc.send('u1', baseNotification, undefined);
      await jest.advanceTimersByTimeAsync(2000);
      const res = await pending;

      expect(res.ok).toBe(true);
      expect(mockSendEachForMulticast).toHaveBeenCalled();
    });
  });

  describe('SOS fan-out', () => {
    it('sends critical pushes as parallel multicast chunks, skipping inactive users', async () => {
      const prisma = makePrisma();
      prisma.user.findMany.mockResolvedValue([
        { id: 'g1', fcmToken: null, notificationPrefs: {} },
        { id: 'g2', fcmToken: null, notificationPrefs: {} },
      ]);
      prisma.device.findMany.mockResolvedValue([
        { userId: 'g1', token: 't1' },
        { userId: 'g2', token: 't2' },
      ]);
      const svc = makeService(prisma);

      await svc.sendToSociety('soc', ['STAFF', 'ADMIN'], {
        title: 'SOS',
        body: 'Help',
        category: 'emergency_sos',
        critical: true,
      });

      const { where } = prisma.user.findMany.mock.calls[0][0];
      expect(where.role).toEqual({ in: ['STAFF', 'ADMIN'] });
      expect(where.status).toEqual({ notIn: ['INACTIVE', 'SUSPENDED', 'REJECTED'] });
      // One multicast for both tokens, no per-recipient badge queries.
      expect(mockSendEachForMulticast).toHaveBeenCalledTimes(1);
      expect(mockSendEachForMulticast.mock.calls[0][0].tokens.sort()).toEqual(['t1', 't2']);
      expect(prisma.notificationLog.groupBy).not.toHaveBeenCalled();
    });
  });
});

describe('isDeadTokenError', () => {
  it.each([
    ['messaging/registration-token-not-registered', '', true],
    ['messaging/invalid-registration-token', '', true],
    ['Unregistered', '', true],
    [
      'messaging/invalid-argument',
      'The registration token is not a valid FCM registration token',
      true,
    ],
    // A MESSAGE problem (e.g. payload over 4 KB) — the token is fine. This
    // used to wipe every recipient's device row on one oversized broadcast.
    ['messaging/invalid-argument', 'Message payload exceeds 4096 bytes', false],
    ['messaging/internal-error', '', false],
    [undefined, undefined, false],
  ])('%s / %s → %s', (code, message, dead) => {
    expect(isDeadTokenError(code, message)).toBe(dead);
  });
});

describe('clampForPush', () => {
  it('leaves short text alone and shortens long text with an ellipsis', () => {
    expect(clampForPush('short', 10)).toBe('short');
    const out = clampForPush('x'.repeat(5000), 900);
    expect(out).toHaveLength(900);
    expect(out.endsWith('…')).toBe(true);
  });
});

/**
 * iOS tokens go to Apple directly.
 *
 * Both apps register the native token, which on iOS is a raw APNs token. FCM
 * rejects those, the rejection was read as a dead token, the device row was
 * deleted, and the app re-registered it on the next launch — so no iPhone ever
 * received a push.
 */
describe('PushService — routing between FCM and APNs', () => {
  const IOS = 'ab'.repeat(32);
  const ANDROID = 'cXyz:APA91bFakeAndroidToken';

  function fakeApns(outcome: object = { ok: true, env: 'production' }) {
    return { send: jest.fn().mockResolvedValue(outcome) };
  }

  function serviceWith(prisma: any, apns: any) {
    return new PushService(makeConfig(), prisma, apns);
  }

  beforeEach(() => {
    jest.clearAllMocks();
    mockSendEachForMulticast.mockResolvedValue(okResponse(1));
  });

  it('never hands an iOS token to Firebase; Apple gets it, with the data under `body`', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+91', fcmToken: null });
    prisma.device.findMany.mockResolvedValue([{ token: IOS, appType: 'staff' }]);
    const apns = fakeApns();

    const res = await (serviceWith(prisma, apns) as any).sendNow('u1', baseNotification, {
      type: 'TASK_ASSIGNED',
      entityId: 't1',
    });

    expect(res).toEqual({ ok: true });
    expect(mockSendEachForMulticast).not.toHaveBeenCalled();
    expect(apns.send).toHaveBeenCalledTimes(1);
    const [token, appType, payload, headers] = apns.send.mock.calls[0];
    expect(token).toBe(IOS);
    expect(appType).toBe('staff');
    expect(payload.body).toEqual(
      expect.objectContaining({ type: 'TASK_ASSIGNED', entityId: 't1' }),
    );
    expect(headers['apns-push-type']).toBe('alert');
  });

  it('routes a legacy User.fcmToken that is really an APNs token to Apple too', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+91', fcmToken: IOS });
    prisma.device.findMany.mockResolvedValue([{ token: ANDROID, appType: 'resident' }]);
    const apns = fakeApns();

    await (serviceWith(prisma, apns) as any).sendNow('u1', baseNotification, undefined);

    expect(mockSendEachForMulticast.mock.calls[0][0].tokens).toEqual([ANDROID]);
    expect(apns.send.mock.calls.map((c: unknown[]) => c[0])).toEqual([IOS]);
  });

  it('keeps an iOS token (in-app only) while Apple push is not configured, instead of deleting it', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+91', fcmToken: null });
    prisma.device.findMany.mockResolvedValue([{ token: IOS, appType: 'resident' }]);

    const res = await (serviceWith(prisma, null) as any).sendNow('u1', baseNotification, undefined);

    expect(res).toEqual(expect.objectContaining({ ok: false, deliveredInApp: true }));
    expect(prisma.device.deleteMany).not.toHaveBeenCalled();
    expect(mockSendEachForMulticast).not.toHaveBeenCalled();
    expect(prisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'SENT', error: 'apns:not_configured' }),
      }),
    );
  });

  it("deletes a token Apple calls dead, and records Apple's reason when delivery fails", async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+91', fcmToken: null });
    prisma.device.findMany.mockResolvedValue([{ token: IOS, appType: 'resident' }]);
    const dead = fakeApns({ ok: false, dead: true, transient: false, reason: 'apns:Unregistered' });

    const res = await (serviceWith(prisma, dead) as any).sendNow('u1', baseNotification, undefined);

    expect(res).toEqual({ ok: false, reason: 'all_failed' });
    expect(prisma.device.deleteMany).toHaveBeenCalledWith({ where: { token: { in: [IOS] } } });
    expect(prisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'FAILED', error: 'apns:Unregistered' }),
      }),
    );
  });

  it('does not delete a token over a transient Apple failure', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+91', fcmToken: null });
    prisma.device.findMany.mockResolvedValue([{ token: IOS, appType: 'resident' }]);
    const flaky = fakeApns({
      ok: false,
      dead: false,
      transient: true,
      reason: 'apns:ServiceUnavailable',
    });

    await (serviceWith(prisma, flaky) as any).sendNow('u1', baseNotification, undefined);

    expect(prisma.device.deleteMany).not.toHaveBeenCalled();
  });

  it('splits a society broadcast: Android tokens to FCM, iOS tokens to Apple', async () => {
    const prisma = makePrisma();
    prisma.user.findMany.mockResolvedValue([
      { id: 'u1', fcmToken: null, notificationPrefs: {} },
      { id: 'u2', fcmToken: null, notificationPrefs: {} },
    ]);
    prisma.device.findMany.mockResolvedValue([
      { userId: 'u1', token: ANDROID, appType: 'resident' },
      { userId: 'u2', token: IOS, appType: 'staff' },
    ]);
    const apns = fakeApns();

    const res = await (serviceWith(prisma, apns) as any).sendToSocietyNow(
      'soc1',
      null,
      { title: 'SOS', body: 'Help', critical: true },
      undefined,
    );

    const fcmTokens = mockSendEachForMulticast.mock.calls.flatMap((c) => c[0].tokens);
    expect(fcmTokens).toEqual([ANDROID]);
    expect(apns.send).toHaveBeenCalledWith(IOS, 'staff', expect.any(Object), expect.any(Object));
    expect(res.sent).toBe(2);
  });

  it('still sends a society broadcast to iPhones when Firebase is not configured', async () => {
    const prisma = makePrisma();
    prisma.user.findMany.mockResolvedValue([{ id: 'u2', fcmToken: null, notificationPrefs: {} }]);
    prisma.device.findMany.mockResolvedValue([{ userId: 'u2', token: IOS, appType: 'resident' }]);
    const apns = fakeApns();
    const svc = serviceWith(prisma, apns);
    (svc as any).initialized = false; // Firebase down

    await svc.sendToSociety('soc1', null, { title: 'SOS', body: 'Help', critical: true });

    expect(apns.send).toHaveBeenCalledTimes(1);
  });
});

/**
 * A push that fails for a passing reason is tried again.
 *
 * Nothing retried before: one FCM hiccup or an Apple 503 and the push was
 * gone for good (FAILED). Now a temporary failure keeps the inbox row QUEUED
 * and books another attempt with backoff; only a final failure is FAILED. A
 * dead token is never retried — retrying cannot fix it.
 */
describe('PushService — retrying temporary failures', () => {
  const ANDROID = 'cXyz:APA91bFakeAndroidToken';

  function setup(fcmError: string | null, attemptQueue = true) {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '+91', fcmToken: null });
    prisma.device.findMany.mockResolvedValue([{ token: ANDROID, appType: 'resident' }]);
    if (fcmError) {
      mockSendEachForMulticast.mockResolvedValue({
        successCount: 0,
        failureCount: 1,
        responses: [{ success: false, error: { code: fcmError, message: 'x' } }],
      });
    } else {
      mockSendEachForMulticast.mockResolvedValue(okResponse(1));
    }
    const svc = new PushService(makeConfig(), prisma as any, null);
    const add = jest.fn().mockResolvedValue({ id: 'job' });
    if (attemptQueue) (svc as any).deferQueue = { add };
    return { prisma, svc, add };
  }

  beforeEach(() => jest.clearAllMocks());

  it('keeps the row QUEUED and books another attempt after a temporary FCM failure', async () => {
    const { prisma, svc, add } = setup('messaging/unavailable');

    const res = await (svc as any).sendNow('u1', baseNotification, undefined);

    expect(res).toEqual({ ok: false, reason: 'retrying', deliveredInApp: true });
    expect(prisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'QUEUED', error: 'fcm:unavailable' }),
      }),
    );
    expect(add).toHaveBeenCalledTimes(1);
    const [, job, opts] = add.mock.calls[0];
    expect(job).toEqual(
      expect.objectContaining({ kind: 'retry', userId: 'u1', logId: 'log-1', attempt: 1 }),
    );
    expect(opts.jobId).toBe('log-1:1');
    expect(opts.delay).toBeGreaterThanOrEqual(5_000);
  });

  it('retries an emergency within seconds, not minutes', async () => {
    const { svc, add } = setup('messaging/internal-error');
    await (svc as any).sendNow('u1', { title: 'SOS', body: 'Help', critical: true }, undefined);
    expect(add.mock.calls[0][2].delay).toBeLessThanOrEqual(2_000);
  });

  it('does not retry a dead token', async () => {
    const { prisma, svc, add } = setup('messaging/registration-token-not-registered');
    const res = await (svc as any).sendNow('u1', baseNotification, undefined);
    expect(res).toEqual({ ok: false, reason: 'all_failed' });
    expect(add).not.toHaveBeenCalled();
    expect(prisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED' }) }),
    );
  });

  it('gives up as FAILED once the attempts are used up', async () => {
    const { prisma, svc, add } = setup('messaging/unavailable');
    const res = await (svc as any).sendNow('u1', baseNotification, undefined, 'log-9', 5);
    expect(res).toEqual({ ok: false, reason: 'all_failed' });
    expect(add).not.toHaveBeenCalled();
    expect(prisma.notificationLog.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'log-9' },
        data: expect.objectContaining({ status: 'FAILED', error: 'fcm:unavailable' }),
      }),
    );
  });

  it('marks FAILED straight away when there is no queue to retry from', async () => {
    const { prisma, svc } = setup('messaging/unavailable', false);
    const res = await (svc as any).sendNow('u1', baseNotification, undefined);
    expect(res).toEqual({ ok: false, reason: 'all_failed' });
    expect(prisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED' }) }),
    );
  });

  it('a successful retry updates the same row to SENT instead of adding another', async () => {
    const { prisma, svc } = setup(null);
    const res = await (svc as any).sendNow('u1', baseNotification, undefined, 'log-7', 2);
    expect(res).toEqual({ ok: true });
    expect(prisma.notificationLog.create).not.toHaveBeenCalled();
    expect(prisma.notificationLog.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'log-7' },
        data: expect.objectContaining({ status: 'SENT' }),
      }),
    );
  });

  it('runs a retry job through the same send path', async () => {
    const { svc } = setup(null);
    const sendNow = jest.spyOn(svc as any, 'sendNow');
    await (svc as any).runJob({
      kind: 'retry',
      userId: 'u1',
      notification: baseNotification,
      data: { type: 'X' },
      logId: 'log-3',
      attempt: 2,
    });
    expect(sendNow).toHaveBeenCalledWith('u1', baseNotification, { type: 'X' }, 'log-3', 2);
  });
});

/**
 * The orphan sweep: a row stuck QUEUED or DEFERRED whose job was lost.
 *
 * Redis runs without persistence on the production box, so a restart drops
 * every delayed job — quiet-hours pushes and retries — while their inbox rows
 * wait forever. The sweep finds rows with no pending job and gives each one
 * more attempt. Rows whose job is still queued are left alone, so a retry in
 * flight is never doubled.
 */
describe('PushService — orphan sweep', () => {
  // 10:00 IST: after the 07:00 quiet-hours boundary.
  const NOW = new Date('2026-12-04T10:00:00+05:30');

  function setup(rows: any[], pendingLogIds: string[] = [], lock: string | null = 'OK') {
    const prisma = makePrisma();
    prisma.notificationLog.findMany.mockResolvedValue(rows);
    const svc = new PushService(makeConfig(), prisma as any, null);
    (svc as any).deferQueue = {
      getJobs: jest.fn().mockResolvedValue(pendingLogIds.map((logId) => ({ data: { logId } }))),
    };
    (svc as any).producerConn = { set: jest.fn().mockResolvedValue(lock) };
    const sendNow = jest.spyOn(svc as any, 'sendNow').mockResolvedValue({ ok: true });
    return { prisma, svc, sendNow };
  }

  const queuedRow = {
    id: 'log-q',
    userId: 'u1',
    status: 'QUEUED',
    title: 'Task',
    body: 'New task',
    category: 'staff_tasks',
    data: { type: 'TASK_ASSIGNED' },
  };

  it('gives a QUEUED row whose retry job was lost one final attempt, on the same row', async () => {
    const { svc, sendNow } = setup([queuedRow]);
    await expect(svc.sweepOrphans(NOW)).resolves.toBe(1);
    expect(sendNow).toHaveBeenCalledWith(
      'u1',
      { title: 'Task', body: 'New task', category: 'staff_tasks' },
      { type: 'TASK_ASSIGNED' },
      'log-q',
      5,
    );
  });

  it('leaves a row alone while its job is still in the queue', async () => {
    const { svc, sendNow } = setup([queuedRow], ['log-q']);
    await expect(svc.sweepOrphans(NOW)).resolves.toBe(0);
    expect(sendNow).not.toHaveBeenCalled();
  });

  it('delivers a quiet-hours row whose deferred job was lost, once 07:00 IST has passed', async () => {
    const deferred = { ...queuedRow, id: 'log-d', status: 'DEFERRED', category: 'community' };
    const { svc, sendNow } = setup([deferred]);
    await svc.sweepOrphans(NOW);
    expect(sendNow).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ category: 'community' }),
      expect.anything(),
      'log-d',
      0,
    );
  });

  it('does nothing when another process holds the sweep lock', async () => {
    const { prisma, svc, sendNow } = setup([queuedRow], [], null);
    await expect(svc.sweepOrphans(NOW)).resolves.toBe(0);
    expect(prisma.notificationLog.findMany).not.toHaveBeenCalled();
    expect(sendNow).not.toHaveBeenCalled();
  });

  it('looks only at recent rows, in bounded batches', async () => {
    const { prisma, svc } = setup([]);
    await svc.sweepOrphans(NOW);
    const args = (prisma.notificationLog.findMany as jest.Mock).mock.calls[0][0];
    expect(args.take).toBeLessThanOrEqual(100);
    expect(args.where.createdAt.gte.getTime()).toBe(NOW.getTime() - 24 * 3_600_000);
    expect(args.where.userId).toEqual({ not: null });
  });
});

/**
 * `send` and `sendToSociety` never reject.
 *
 * About thirty callers fire pushes as `void this.push.send(...)`, several with
 * an empty `.catch(() => {})` and a comment. A database error inside the send
 * path became an unhandled rejection or vanished without a trace. The service
 * now owns that: it logs the failure with context and resolves.
 */
describe('PushService — never rejects', () => {
  it('send resolves with reason "error" and logs it when the database fails', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockRejectedValue(new Error('connection reset'));
    const svc = new PushService(makeConfig(), prisma as any, null);
    const logged = jest.spyOn((svc as any).logger, 'error').mockImplementation(() => undefined);

    await expect(svc.send('u1', baseNotification)).resolves.toEqual({ ok: false, reason: 'error' });
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('connection reset'));
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('user=u1'));
  });

  it('sendToSociety resolves with zero counts and logs it when the database fails', async () => {
    const prisma = makePrisma();
    prisma.user.findMany.mockRejectedValue(new Error('timeout'));
    const svc = new PushService(makeConfig(), prisma as any, null);
    const logged = jest.spyOn((svc as any).logger, 'error').mockImplementation(() => undefined);

    await expect(
      svc.sendToSociety('soc1', null, { title: 'SOS', body: 'Help', critical: true }),
    ).resolves.toEqual({ sent: 0, failed: 0, cleaned: 0, queued: false });
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('society=soc1'));
  });
});

/**
 * "Test my notifications": one push per phone, each result reported.
 *
 * The settings test screens only fired LOCAL notifications, which prove
 * nothing about the server, FCM or APNs. This sends a real push to each of
 * the user's devices separately and says what each provider answered.
 */
describe('PushService.testUserDevices', () => {
  const IOS = 'ab'.repeat(32);
  const ANDROID = 'cXyz:APA91bFakeAndroidTokenEndingQWERTY';

  it('pushes each phone separately, reports each result, and writes one inbox row', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ fcmToken: null });
    prisma.device.findMany.mockResolvedValue([
      { token: IOS, appType: 'resident' },
      { token: ANDROID, appType: 'resident' },
    ]);
    mockSendEachForMulticast.mockResolvedValue({
      successCount: 0,
      failureCount: 1,
      responses: [{ success: false, error: { code: 'messaging/unavailable', message: 'x' } }],
    });
    const apns = { send: jest.fn().mockResolvedValue({ ok: true, env: 'production' }) };
    const svc = new PushService(makeConfig(), prisma as any, apns);

    const res = await svc.testUserDevices('u1');

    expect(res.devices).toEqual([
      expect.objectContaining({ provider: 'apns', ok: true, tokenSuffix: IOS.slice(-6) }),
      expect.objectContaining({
        provider: 'fcm',
        ok: false,
        reason: 'fcm:unavailable',
        tokenSuffix: 'QWERTY',
      }),
    ]);
    // A token is a credential: never echo it whole.
    expect(JSON.stringify(res)).not.toContain(IOS);
    // A muted category or quiet hours must not hide a deliberate test.
    expect(prisma.notificationPreference.findUnique).not.toHaveBeenCalled();
    expect(prisma.notificationLog.create).toHaveBeenCalledTimes(1);
    expect(prisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'SENT', error: 'fcm:unavailable' }),
      }),
    );
  });

  it('says plainly when the user has no registered phone', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ fcmToken: null });
    prisma.device.findMany.mockResolvedValue([]);
    const res = await new PushService(makeConfig(), prisma as any, null).testUserDevices('u1');
    expect(res.devices).toEqual([]);
    expect(prisma.notificationLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ error: 'no_device' }) }),
    );
  });
});
