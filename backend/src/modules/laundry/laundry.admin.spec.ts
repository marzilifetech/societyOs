/**
 * Admin → Laundry showed "Invalid Date" and a blank time slot on every booking:
 * the admin list returned raw rows, without the `date` / `timeSlot` (IST) the
 * resident list adds — and each resident's whole user record. What would make
 * this fail: the admin rows losing date/timeSlot, or the query including the
 * whole user again.
 */
import { LaundryService } from './laundry.service';

it('admin bookings carry the IST date and time slot, and only the resident’s name and flat', async () => {
  const findMany = jest.fn().mockResolvedValue([
    {
      id: 'b-1',
      scheduledAt: new Date('2026-12-05T04:30:00.000Z'), // 10:00 IST
      status: 'SCHEDULED',
      resident: { user: { name: 'Asha Rao' }, flat: { block: 'A', number: '101' } },
    },
  ]);
  const prisma = { laundryBooking: { findMany } };
  const svc = new LaundryService(prisma as any, {} as any, {} as any);
  const rows = await svc.getAll('society-1');

  expect(rows[0]).toEqual(
    expect.objectContaining({ id: 'b-1', date: '2026-12-05', timeSlot: '10:00' }),
  );
  expect(findMany.mock.calls[0][0].include).toEqual({
    resident: {
      select: {
        user: { select: { name: true } },
        flat: { select: { block: true, number: true } },
      },
    },
  });
});
