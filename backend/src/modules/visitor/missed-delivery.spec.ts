import { MissedDeliveryAlerts } from './missed-delivery.alerts';

/**
 * Missed-delivery alerts (BRD 3.1.1 "Delivery management: … missed delivery
 * alerts"). The gate asks the flat about a delivery; the prompt lapses after
 * 30 minutes (GATE_PROMPT_TTL_MS) and, until now, nothing more was said — a
 * resident whose phone was off came back to nothing.
 *
 * What would make these fail: an alert for a delivery someone answered, the
 * guard let in, or a resident booked themselves; an alert before the prompt
 * lapsed, or for one from days ago on the first run; a second alert for the
 * same delivery (after a restart, or on the next sweep); someone outside the
 * household, or awaiting approval, told who is at the flat's gate; the
 * visitor's state changed (the guard must still be able to check them in).
 */
const ist = (s: string) => new Date(`${s}+05:30`);

const DELIVERY = {
  id: 'v-1',
  name: 'Ravi',
  deliveryPartner: 'Amazon',
  createdAt: ist('2026-12-14T15:10:00'),
  resident: { userId: 'u-asha', flatId: 'f-204' },
};

function setup() {
  const prisma: any = {
    visitor: {
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn(),
      update: jest.fn(),
    },
    notificationLog: { findMany: jest.fn().mockResolvedValue([]) },
    resident: {
      findMany: jest.fn().mockResolvedValue([{ userId: 'u-asha' }, { userId: 'u-vikram' }]),
    },
  };
  const push: any = { send: jest.fn().mockResolvedValue({ ok: true }) };
  const alerts = new MissedDeliveryAlerts(prisma, push);
  return { prisma, push, alerts };
}

afterEach(() => jest.useRealTimers());

it('looks only at deliveries logged at the gate and still unanswered 30 minutes on, from the last two hours', async () => {
  const now = ist('2026-12-14T15:45:00');
  const { prisma, alerts } = setup();
  await alerts.sweep(now);
  expect(prisma.visitor.findMany.mock.calls[0][0].where).toEqual({
    type: 'DELIVERY',
    status: 'EXPECTED',
    approvalStatus: 'PENDING',
    createdByStaffId: { not: null },
    createdAt: { gte: ist('2026-12-14T13:45:00'), lte: ist('2026-12-14T15:15:00') },
  });
});

it('tells everyone in the flat who came, from where and when, and opens the request', async () => {
  const { prisma, push, alerts } = setup();
  prisma.visitor.findMany.mockResolvedValue([DELIVERY]);
  await alerts.sweep(ist('2026-12-14T15:45:00'));
  for (const user of ['u-asha', 'u-vikram']) {
    expect(push.send).toHaveBeenCalledWith(
      user,
      {
        title: 'You missed a delivery from Amazon',
        body: 'Ravi came to the gate at 3:10 pm and nobody answered. If it is still there, tap to tell the gate what to do.',
        category: 'deliveries',
        collapseKey: 'delivery-missed:v-1',
      },
      { type: 'DELIVERY_MISSED', entityId: 'v-1' },
    );
  }
  expect(push.send).toHaveBeenCalledTimes(2);
});

it('names a free-text partner as typed, and says just "a delivery" without one', async () => {
  const { prisma, push, alerts } = setup();
  prisma.resident.findMany.mockResolvedValue([]);
  prisma.visitor.findMany.mockResolvedValue([
    { ...DELIVERY, id: 'v-2', deliveryPartner: 'Other: Porter' },
    { ...DELIVERY, id: 'v-3', deliveryPartner: null },
  ]);
  await alerts.sweep(ist('2026-12-14T15:45:00'));
  const titles = push.send.mock.calls.map((c: any[]) => c[1].title);
  expect(titles).toEqual(['You missed a delivery from Porter', 'You missed a delivery']);
});

it('tells only approved, current members of the flat', async () => {
  const { prisma, alerts } = setup();
  prisma.visitor.findMany.mockResolvedValue([DELIVERY]);
  await alerts.sweep(ist('2026-12-14T15:45:00'));
  expect(prisma.resident.findMany.mock.calls[0][0].where).toEqual({
    flatId: 'f-204',
    deletedAt: null,
    user: { status: 'ACTIVE' },
  });
});

it('never alerts twice for one delivery: not after a restart, not on the next sweep', async () => {
  const { prisma, push, alerts } = setup();
  prisma.visitor.findMany.mockResolvedValue([DELIVERY, { ...DELIVERY, id: 'v-2' }]);
  // Already in the notification log (sent before a restart).
  prisma.notificationLog.findMany.mockResolvedValue([{ dedupKey: 'delivery-missed:v-1' }]);
  await alerts.sweep(ist('2026-12-14T15:45:00'));
  expect(prisma.notificationLog.findMany.mock.calls[0][0].where).toEqual({
    dedupKey: { in: ['delivery-missed:v-1', 'delivery-missed:v-2'] },
  });
  expect(push.send.mock.calls.every((c: any[]) => c[1].collapseKey === 'delivery-missed:v-2')).toBe(
    true,
  );
  push.send.mockClear();
  // The next sweep, with the log not (yet) showing v-2 — a muted category writes no row.
  await alerts.sweep(ist('2026-12-14T15:50:00'));
  expect(push.send).not.toHaveBeenCalled();
});

it('leaves the visitor as it is, so the guard can still check them in', async () => {
  const { prisma, alerts } = setup();
  prisma.visitor.findMany.mockResolvedValue([DELIVERY]);
  await alerts.sweep(ist('2026-12-14T15:45:00'));
  expect(prisma.visitor.updateMany).not.toHaveBeenCalled();
  expect(prisma.visitor.update).not.toHaveBeenCalled();
});

it('sweeps every five minutes while the server runs, and stops with it', async () => {
  jest.useFakeTimers();
  const { alerts } = setup();
  const sweep = jest.spyOn(alerts, 'sweep').mockResolvedValue(undefined);
  alerts.onModuleInit();
  jest.advanceTimersByTime(5 * 60_000);
  expect(sweep).toHaveBeenCalledTimes(1);
  alerts.onModuleDestroy();
  jest.advanceTimersByTime(15 * 60_000);
  expect(sweep).toHaveBeenCalledTimes(1);
});

it('a failed sweep is logged, and the next one still runs', async () => {
  jest.useFakeTimers();
  const { alerts } = setup();
  const warn = jest.spyOn((alerts as any).logger, 'warn').mockImplementation(() => undefined);
  const sweep = jest
    .spyOn(alerts, 'sweep')
    .mockRejectedValueOnce(new Error('db down'))
    .mockResolvedValue(undefined);
  alerts.onModuleInit();
  jest.advanceTimersByTime(5 * 60_000);
  await Promise.resolve();
  await Promise.resolve();
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('db down'));
  jest.advanceTimersByTime(5 * 60_000);
  expect(sweep).toHaveBeenCalledTimes(2);
  alerts.onModuleDestroy();
});
