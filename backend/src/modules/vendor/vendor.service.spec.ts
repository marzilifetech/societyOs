/**
 * Admin → Vendors → Orders shows each order's flat as block-number; the list
 * selected the flat without its block. What would make this fail: the block
 * dropped from the select again.
 */
import { VendorService } from './vendor.service';

it('admin orders carry the flat with its block', async () => {
  const findMany = jest.fn().mockResolvedValue([]);
  const prisma = { vendorOrder: { findMany, count: jest.fn().mockResolvedValue(0) } };
  await new VendorService(prisma as any).allOrders('society-1');
  const flat = findMany.mock.calls[0][0].select.resident.select.flat.select;
  expect(flat).toEqual(expect.objectContaining({ block: true, number: true }));
});
