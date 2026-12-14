/**
 * Admin → Security. Incidents store the reporter as a bare user id (no
 * relation), and patrol rounds included each guard's whole user record — so
 * "Reported by", "Flat" and the round's "Staff" column were always "—".
 *
 * What would make these fail: incidents leaving without their reporter's
 * name, or rounds selecting the guard's whole user again (phone, tokens).
 */
import { SecurityService } from './security.service';

it('each incident carries its reporter: name, and flat when a resident reported it', async () => {
  const prisma = {
    securityIncident: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'i-1', reportedBy: 'u-guard', type: 'THEFT' },
        { id: 'i-2', reportedBy: 'u-resident', type: 'NOISE' },
        { id: 'i-3', reportedBy: 'u-gone', type: 'OTHER' },
      ]),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'u-guard', name: 'Suresh', resident: null },
        { id: 'u-resident', name: 'Asha Rao', resident: { flat: { block: 'A', number: '101' } } },
      ]),
    },
  };
  const rows = await new SecurityService(prisma as any, {} as any).getIncidents('society-1');

  expect(prisma.user.findMany).toHaveBeenCalledWith({
    where: { id: { in: ['u-guard', 'u-resident', 'u-gone'] } },
    select: {
      id: true,
      name: true,
      resident: { select: { flat: { select: { block: true, number: true } } } },
    },
  });
  expect(rows.map((r: any) => r.reporter)).toEqual([
    { name: 'Suresh', flat: null },
    { name: 'Asha Rao', flat: { block: 'A', number: '101' } },
    null,
  ]);
  expect(rows[0].reportedBy).toBe('u-guard');
});

it('rounds carry the guard’s name and designation, not their whole user record', async () => {
  const prisma = { securityRound: { findMany: jest.fn().mockResolvedValue([]) } };
  await new SecurityService(prisma as any, {} as any).getRounds('society-1');
  expect(prisma.securityRound.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      include: { staff: { select: { designation: true, user: { select: { name: true } } } } },
    }),
  );
});

it('a day of rounds is the day in India, not on the server’s UTC clock', async () => {
  // setHours() on a UTC server put a round walked at 02:00 IST on the day
  // before, and dropped the last 5½ hours of the evening.
  const prisma = { securityRound: { findMany: jest.fn().mockResolvedValue([]) } };
  await new SecurityService(prisma as any, {} as any).getRounds('society-1', '2026-12-07');

  expect(prisma.securityRound.findMany.mock.calls[0][0].where).toEqual({
    societyId: 'society-1',
    startedAt: {
      gte: new Date('2026-12-06T18:30:00.000Z'),
      lt: new Date('2026-12-07T18:30:00.000Z'),
    },
  });
});

it('a date that is not a calendar day filters nothing rather than throwing', async () => {
  const prisma = { securityRound: { findMany: jest.fn().mockResolvedValue([]) } };
  await new SecurityService(prisma as any, {} as any).getRounds('society-1', 'not-a-day');

  expect(prisma.securityRound.findMany.mock.calls[0][0].where).toEqual({ societyId: 'society-1' });
});
