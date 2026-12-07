/**
 * Admin → Vendors → Orders shows each order's flat as block-number; the list
 * selected the flat without its block. What would make this fail: the block
 * dropped from the select again.
 */
import { BadRequestException, NotFoundException } from '@nestjs/common';

import { VendorService } from './vendor.service';

it('admin orders carry the flat with its block', async () => {
  const findMany = jest.fn().mockResolvedValue([]);
  const prisma = { vendorOrder: { findMany, count: jest.fn().mockResolvedValue(0) } };
  await new VendorService(prisma as any).allOrders('society-1');
  const flat = findMany.mock.calls[0][0].select.resident.select.flat.select;
  expect(flat).toEqual(expect.objectContaining({ block: true, number: true }));
});

/**
 * The tenant extension does not scope a lookup by id, so each of these took
 * any society's vendor or order: an admin could edit, switch off or move the
 * order of another society's vendor by its id, and a resident could order
 * from one. What would make these fail: the lookup going back to
 * `findUnique({ where: { id } })` without the caller's society.
 */
describe('vendors are reached only within the caller’s society', () => {
  const mine = { id: 'v-1', societyId: 'society-1', isActive: true };

  function service(vendor: object | null, order: object | null = null) {
    const prisma = {
      vendor: {
        findFirst: jest.fn().mockResolvedValue(vendor),
        update: jest.fn().mockResolvedValue({}),
      },
      vendorOrder: {
        findFirst: jest.fn().mockResolvedValue(order),
        update: jest.fn().mockResolvedValue({}),
        create: jest.fn().mockResolvedValue({}),
      },
      resident: { findUnique: jest.fn().mockResolvedValue({ id: 'r-1' }) },
    };
    return { svc: new VendorService(prisma as any), prisma };
  }

  it('looks a vendor up by id and society together', async () => {
    const { svc, prisma } = service(mine);
    await svc.getVendor('v-1', 'society-1');
    expect(prisma.vendor.findFirst).toHaveBeenCalledWith({
      where: { id: 'v-1', societyId: 'society-1' },
    });
  });

  it('does not update, or switch off, another society’s vendor', async () => {
    const { svc, prisma } = service(null);
    await expect(svc.updateVendor('v-9', 'society-1', { isActive: false })).rejects.toThrow(
      NotFoundException,
    );
    await expect(svc.softDeleteVendor('v-9', 'society-1')).rejects.toThrow(NotFoundException);
    expect(prisma.vendor.update).not.toHaveBeenCalled();
  });

  it('does not move another society’s order', async () => {
    const { svc, prisma } = service(mine, null);
    await expect(
      svc.updateOrderStatus('o-9', 'society-1', { status: 'DELIVERED' as any }),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.vendorOrder.findFirst).toHaveBeenCalledWith({
      where: { id: 'o-9', societyId: 'society-1' },
    });
    expect(prisma.vendorOrder.update).not.toHaveBeenCalled();
  });

  it('does not take an order for another society’s vendor, or one switched off', async () => {
    const order = { items: [{ name: 'Milk', quantity: 1, unitPrice: 30 }] };

    const other = service(null);
    await expect(other.svc.placeOrder('v-9', 'user-1', 'society-1', order)).rejects.toThrow(
      NotFoundException,
    );
    expect(other.prisma.vendorOrder.create).not.toHaveBeenCalled();

    const off = service({ ...mine, isActive: false });
    await expect(off.svc.placeOrder('v-1', 'user-1', 'society-1', order)).rejects.toThrow(
      BadRequestException,
    );
    expect(off.prisma.vendorOrder.create).not.toHaveBeenCalled();
  });
});

/**
 * Switching a vendor off in the admin console made it vanish from the admin
 * list, so it could never be switched back on. What would make this fail:
 * the list filtering on isActive for the office again.
 */
describe('listVendors', () => {
  function list(includeInactive?: boolean) {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = { vendor: { findMany, count: jest.fn().mockResolvedValue(0) } };
    return new VendorService(prisma as any)
      .listVendors('society-1', undefined, 1, 20, { includeInactive })
      .then(() => findMany.mock.calls[0][0].where);
  }

  it('shows residents only the vendors taking orders', async () => {
    expect(await list()).toEqual({ societyId: 'society-1', isActive: true });
  });

  it('shows the office every vendor, switched off or not', async () => {
    expect(await list(true)).toEqual({ societyId: 'society-1' });
  });
});
