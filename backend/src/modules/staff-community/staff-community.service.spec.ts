/**
 * Staff notices: the society's emergency broadcasts appear in the guards'
 * Notices list. Each now says who posted it (Notice.createdBy, name only).
 * What would make this fail: the broadcast query not selecting the author,
 * or the mapping into the staff list dropping it.
 */
import { StaffCommunityService } from './staff-community.service';

function service(broadcasts: unknown[]) {
  const prisma = {
    staffNotice: { findMany: jest.fn().mockResolvedValue([]) },
    notice: { findMany: jest.fn().mockResolvedValue(broadcasts) },
  };
  return { prisma, svc: new StaffCommunityService(prisma as any, {} as any, {} as any) };
}

it('each society broadcast in the staff list carries its author name', async () => {
  const published = new Date();
  const { prisma, svc } = service([
    {
      id: 'n-1',
      title: 'Fire drill',
      body: 'Assemble at gate 2',
      isPinned: false,
      publishedAt: published,
      expiresAt: null,
      createdAt: published,
      createdBy: { name: 'Ravi Kumar' },
    },
  ]);
  const notices = await svc.getNotices('society-1');
  expect(prisma.notice.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      select: expect.objectContaining({ createdBy: { select: { name: true } } }),
    }),
  );
  expect(notices[0]).toEqual(
    expect.objectContaining({ id: 'n-1', createdBy: { name: 'Ravi Kumar' } }),
  );
});
