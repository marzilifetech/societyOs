/**
 * Staff → Laundry pickups (BRD §4.6). The pickup screen existed, but staff
 * had no list to reach it from: the only list was admin-only.
 *
 * What would make these fail: another society's bookings reaching a staff
 * phone; a status that is not a booking status reaching Prisma (a 500); the
 * route opened to residents; the soonest pickup not first; the admin status
 * change taking an unvalidated body again.
 */
import { UserRole } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { LaundryStatusQueryDto, UpdateLaundryStatusDto } from './dto/laundry.dto';
import { LaundryController } from './laundry.controller';
import { LaundryService } from './laundry.service';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';

const row = {
  id: 'b-1',
  scheduledAt: new Date('2026-12-14T04:30:00.000Z'), // 10:00 IST
  status: 'SCHEDULED',
  type: 'WASH_FOLD',
  resident: { user: { name: 'Asha Rao' }, flat: { block: 'A', number: '101' } },
};

function service() {
  const findMany = jest.fn().mockResolvedValue([row]);
  const svc = new LaundryService({ laundryBooking: { findMany } } as any, {} as any, {} as any);
  return { svc, findMany };
}

describe('LaundryService.getForStaff', () => {
  it('lists only this society’s bookings to pick up, soonest first, by default', async () => {
    const { svc, findMany } = service();
    const rows = await svc.getForStaff('society-1');
    const args = findMany.mock.calls[0][0];
    expect(args.where).toEqual({ societyId: 'society-1', status: 'SCHEDULED' });
    expect(args.orderBy).toEqual({ scheduledAt: 'asc' });
    expect(args.take).toBeLessThanOrEqual(100);
    expect(rows[0]).toEqual(
      expect.objectContaining({ id: 'b-1', date: '2026-12-14', timeSlot: '10:00' }),
    );
  });

  it('shows picked-up bookings most recent first', async () => {
    const { svc, findMany } = service();
    await svc.getForStaff('society-1', 'PICKED_UP' as any);
    const args = findMany.mock.calls[0][0];
    expect(args.where).toEqual({ societyId: 'society-1', status: 'PICKED_UP' });
    expect(args.orderBy).toEqual({ scheduledAt: 'desc' });
  });

  it('carries only the resident’s name and flat', async () => {
    const { svc, findMany } = service();
    await svc.getForStaff('society-1');
    expect(findMany.mock.calls[0][0].include).toEqual({
      resident: {
        select: {
          user: { select: { name: true } },
          flat: { select: { block: true, number: true } },
        },
      },
    });
  });
});

describe('validation', () => {
  const fields = async <T extends object>(cls: new () => T, body: object) =>
    (await validate(plainToInstance(cls, body))).map((e) => e.property);

  it('the staff list takes a booking status or none, nothing else', async () => {
    expect(await fields(LaundryStatusQueryDto, {})).toEqual([]);
    expect(await fields(LaundryStatusQueryDto, { status: 'PICKED_UP' })).toEqual([]);
    expect(await fields(LaundryStatusQueryDto, { status: 'LOST' })).toEqual(['status']);
  });

  it('the admin status change needs a real booking status', async () => {
    expect(await fields(UpdateLaundryStatusDto, { status: 'READY' })).toEqual([]);
    expect(await fields(UpdateLaundryStatusDto, { status: 'BOGUS' })).toEqual(['status']);
    expect(await fields(UpdateLaundryStatusDto, {})).toEqual(['status']);
  });
});

it('the staff list is for staff only', () => {
  const handler = LaundryController.prototype.getForStaff;
  expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([UserRole.STAFF]);
});
