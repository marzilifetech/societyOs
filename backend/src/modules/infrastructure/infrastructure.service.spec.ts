/**
 * The tenant extension does not scope a lookup by id, so each of these took
 * any society's lift, generator or incident: anyone signed in could report an
 * incident against another society's item (and flip it to FAULT), and an
 * admin or staff member could change its status or resolve its incidents.
 * What would make these fail: a lookup going back to `findUnique` by id
 * without the caller's society.
 */
import { NotFoundException } from '@nestjs/common';

import { InfrastructureService } from './infrastructure.service';

function service({ item = null as object | null, incident = null as object | null } = {}) {
  const prisma = {
    infrastructureItem: {
      findFirst: jest.fn().mockResolvedValue(item),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue({}),
    },
    infraIncident: {
      findFirst: jest.fn().mockResolvedValue(incident),
      create: jest.fn().mockResolvedValue({ severity: 'LOW' }),
      update: jest.fn().mockResolvedValue({}),
      count: jest.fn().mockResolvedValue(1),
    },
  };
  return { svc: new InfrastructureService(prisma as any), prisma };
}

describe('infrastructure is reached only within the caller’s society', () => {
  it('looks an item up by id and society together', async () => {
    const { svc, prisma } = service({ item: { id: 'i-1' } });
    await svc.findOne('i-1', 'society-1');
    expect(prisma.infrastructureItem.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'i-1', societyId: 'society-1' } }),
    );
  });

  it('does not take a report against another society’s item', async () => {
    const { svc, prisma } = service();
    await expect(
      svc.reportIncident('user-1', 'society-1', { itemId: 'i-9', description: 'Stuck' }),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.infraIncident.create).not.toHaveBeenCalled();
  });

  it('does not change another society’s item', async () => {
    const { svc, prisma } = service();
    await expect(
      svc.updateStatus('i-9', 'society-1', 'user-1', { status: 'FAULT' as any }),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.infrastructureItem.update).not.toHaveBeenCalled();
  });

  it('does not resolve another society’s incident', async () => {
    const { svc, prisma } = service();
    await expect(svc.resolveIncident('x-9', 'society-1', {}, 'user-1')).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.infraIncident.findFirst).toHaveBeenCalledWith({
      where: { id: 'x-9', item: { societyId: 'society-1' } },
    });
    expect(prisma.infraIncident.update).not.toHaveBeenCalled();
  });
});

/**
 * The status board carried at most three open incidents per item, so a
 * fourth could never be seen, or resolved, from the admin console. What
 * would make this fail: the cap going back to three.
 */
it('the status board carries every open incident an item is likely to have', async () => {
  const { svc, prisma } = service();
  await svc.getStatus('society-1');
  const { incidents } = prisma.infrastructureItem.findMany.mock.calls[0][0].include;
  expect(incidents.where).toEqual({ resolvedAt: null });
  expect(incidents.take).toBeGreaterThanOrEqual(20);
});
