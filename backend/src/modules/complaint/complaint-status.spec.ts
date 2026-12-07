/**
 * PATCH /complaints/:id/status — an admin changes a complaint's status.
 *
 * What would make these fail:
 * - the complaint looked up by id alone — the tenant extension does not
 *   scope a lookup or an update by id, so an admin of one society could
 *   change, and push about, a complaint in another;
 * - the updated complaint coming back with the resident's whole User row
 *   (PAN and Aadhaar URLs, date of birth, notes) instead of a brief.
 */
import { NotFoundException } from '@nestjs/common';

import { ComplaintService } from './complaint.service';
import { RESIDENT_BRIEF } from '../../common/prisma-selects';

function setup(existing: unknown) {
  const prisma = {
    complaint: {
      findFirst: jest.fn().mockResolvedValue(existing),
      findUnique: jest.fn().mockResolvedValue(existing),
      update: jest.fn().mockResolvedValue({
        id: 'c1',
        status: 'RESOLVED',
        title: 'Lift stuck',
        residentId: 'res-1',
        resident: { userId: 'u-1' },
      }),
    },
  };
  const gateway = { emitComplaintUpdated: jest.fn() };
  const push = { send: jest.fn().mockResolvedValue({}) };
  const service = new ComplaintService(prisma as any, gateway as any, push as any);
  return { prisma, gateway, push, service };
}

it('changes a complaint only in the admin’s own society', async () => {
  const { prisma, gateway, service } = setup(null);

  await expect(service.update('c-other', { status: 'RESOLVED' } as any, 'soc-1')).rejects.toThrow(
    NotFoundException,
  );

  expect(prisma.complaint.findFirst).toHaveBeenCalledWith({
    where: { id: 'c-other', societyId: 'soc-1' },
  });
  expect(prisma.complaint.update).not.toHaveBeenCalled();
  expect(gateway.emitComplaintUpdated).not.toHaveBeenCalled();
});

it('returns the resident by name, phone and flat only', async () => {
  const { prisma, service } = setup({ id: 'c1', status: 'OPEN', societyId: 'soc-1' });

  await service.update('c1', { status: 'RESOLVED' } as any, 'soc-1');

  const args = prisma.complaint.update.mock.calls[0][0];
  expect(args.include.resident).toEqual(RESIDENT_BRIEF);
  expect(JSON.stringify(args)).not.toContain('"user":true');
});

it('still tells the resident when the status changes', async () => {
  const { push, service } = setup({ id: 'c1', status: 'OPEN', societyId: 'soc-1' });

  await service.update('c1', { status: 'RESOLVED' } as any, 'soc-1');

  expect(push.send).toHaveBeenCalledWith('u-1', expect.anything(), expect.anything());
});

/*
 * GET /complaints (admins). Same rules as the admin console's list: a brief
 * of the resident, and no author at all on an anonymous complaint.
 */
describe('findBySociety', () => {
  const resident = { id: 'res-1', userId: 'u-1', user: { name: 'Asha Rao' }, flat: null };

  it('asks for the resident by name, phone and flat only', async () => {
    const { prisma, service } = setup(null);
    (prisma.complaint as any).findMany = jest.fn().mockResolvedValue([]);
    await service.findBySociety('soc-1');

    const args = (prisma.complaint as any).findMany.mock.calls[0][0];
    expect(args.include.resident).toEqual(RESIDENT_BRIEF);
    expect(JSON.stringify(args)).not.toContain('"user":true');
  });

  it('sends an anonymous complaint without its author', async () => {
    const { prisma, service } = setup(null);
    (prisma.complaint as any).findMany = jest.fn().mockResolvedValue([
      { id: 'c-1', isAnonymous: true, residentId: 'res-1', resident },
      { id: 'c-2', isAnonymous: false, residentId: 'res-1', resident },
    ]);

    const [anon, named] = (await service.findBySociety('soc-1')) as Array<Record<string, unknown>>;

    expect(anon).toEqual({ id: 'c-1', isAnonymous: true, resident: null });
    expect(named.resident).toEqual(resident);
  });
});
