/**
 * Admin dashboard → Recent Activity. SOS entries read "SOS Alert from flat"
 * — the label was a fixed string, with no name and no flat — and visitor
 * entries said "for null" when a resident had no name yet.
 *
 * What would make this fail: the SOS label losing who raised it or where,
 * a "null" in a label, or the visitor query including whole user records.
 */
import { AdminService } from './admin.service';

function service(prisma: Record<string, unknown>) {
  const none = {} as any;
  return new AdminService(prisma as any, none, none, none, none, none, none);
}

it('says who raised each SOS and from which flat, and never prints null', async () => {
  const at = new Date('2026-12-04T10:00:00Z');
  const prisma = {
    visitor: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { id: 'v-1', name: 'Ravi', createdAt: at, resident: { user: { name: null } } },
        ]),
    },
    serviceRequest: { findMany: jest.fn().mockResolvedValue([]) },
    complaint: { findMany: jest.fn().mockResolvedValue([]) },
    sosAlert: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 's-1',
          createdAt: new Date('2026-12-04T11:00:00Z'),
          // SosAlert.resident is the USER who raised it; the flat is on their Resident.
          resident: { name: 'Asha Rao', resident: { flat: { block: 'A', number: '101' } } },
        },
      ]),
    },
  };
  const feed = await service(prisma).getActivityFeed('society-1');

  expect(feed.map((f: { label: string }) => f.label)).toEqual([
    'SOS: Asha Rao, A-101',
    'Visitor: Ravi for a resident',
  ]);
  expect(prisma.visitor.findMany.mock.calls[0][0].include).toEqual({
    resident: { select: { user: { select: { name: true } } } },
  });
});

it('an SOS from someone with no flat (staff) or no name still reads cleanly', async () => {
  const prisma = {
    visitor: { findMany: jest.fn().mockResolvedValue([]) },
    serviceRequest: { findMany: jest.fn().mockResolvedValue([]) },
    complaint: { findMany: jest.fn().mockResolvedValue([]) },
    sosAlert: {
      findMany: jest.fn().mockResolvedValue([
        { id: 's-2', createdAt: new Date(), resident: { name: 'Suresh', resident: null } },
        { id: 's-3', createdAt: new Date(0), resident: { name: null, resident: null } },
      ]),
    },
  };
  const feed = await service(prisma).getActivityFeed('society-1');
  expect(feed.map((f: { label: string }) => f.label)).toEqual(['SOS: Suresh', 'SOS alert']);
});
