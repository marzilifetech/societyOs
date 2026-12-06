/**
 * Complaint History names who is handling each complaint. The detail route
 * already sent `assignedStaff` (a name); the list route sent raw rows, so the
 * screen's "Assigned to …" line never showed.
 *
 * What would make these fail: the list not sending the name, or sending the
 * staff member's whole record.
 */
import { ComplaintService } from './complaint.service';

function setup(rows: unknown[]) {
  const prisma = {
    resident: {
      findFirst: jest.fn().mockResolvedValue({ id: 'res-1', userId: 'user-1' }),
      findUnique: jest.fn().mockResolvedValue({ id: 'res-1', userId: 'user-1' }),
    },
    complaint: { findMany: jest.fn().mockResolvedValue(rows) },
  };
  const service = new ComplaintService(prisma as any, {} as any, {} as any);
  return { prisma, service };
}

it("sends the assigned staff member's name — and only the name", async () => {
  const { prisma, service } = setup([
    { id: 'c1', status: 'IN_PROGRESS', assignedTo: { user: { name: 'Ramesh Kumar' } } },
    { id: 'c2', status: 'OPEN', assignedTo: null },
  ]);

  const rows = (await service.findByResident('user-1')) as Array<Record<string, unknown>>;

  expect(rows.map((r) => r.assignedStaff)).toEqual(['Ramesh Kumar', null]);
  expect(rows[0]).not.toHaveProperty('assignedTo');
  expect(prisma.complaint.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      include: { assignedTo: { select: { user: { select: { name: true } } } } },
    }),
  );
});
