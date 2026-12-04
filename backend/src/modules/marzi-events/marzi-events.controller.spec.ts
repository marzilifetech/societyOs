/**
 * The resident-facing routes. Each acts as the signed-in user (never an id
 * from the request), takes event ids only as UUIDs, and books without a body.
 *
 * What would make these fail: a route reachable without sign-in; a booking
 * made for someone other than the caller; a slug or junk id passed to Marzi.
 */
import { ParseUUIDPipe } from '@nestjs/common';
import { GUARDS_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants';

import { MarziEventsController } from './marzi-events.controller';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

const user = { sub: 'user-1' } as any;

function setup() {
  const service = {
    list: jest.fn().mockResolvedValue({ events: [], page: 1, hasNext: false }),
    detail: jest.fn().mockResolvedValue({ id: 'e1' }),
    book: jest.fn().mockResolvedValue({ bookingRef: 'SCM-1', status: 'CONFIRMED' }),
  };
  return { service, controller: new MarziEventsController(service as any) };
}

it('every route needs a signed-in user', () => {
  expect(Reflect.getMetadata(GUARDS_METADATA, MarziEventsController)).toContain(JwtAuthGuard);
});

it('lists, shows and books as the caller', async () => {
  const { service, controller } = setup();
  await controller.list(user, { page: 2, city: 'Mumbai' });
  expect(service.list).toHaveBeenCalledWith('user-1', { page: 2, city: 'Mumbai' });

  await controller.detail(user, 'e1');
  expect(service.detail).toHaveBeenCalledWith('user-1', 'e1');

  await expect(controller.book(user, 'e1')).resolves.toEqual({
    bookingRef: 'SCM-1',
    status: 'CONFIRMED',
  });
  expect(service.book).toHaveBeenCalledWith('user-1', 'e1');
});

it('takes the event id only as a UUID', () => {
  for (const method of ['detail', 'book'] as const) {
    const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, MarziEventsController, method) ?? {};
    const pipes = Object.values(args).flatMap((a: any) => a.pipes ?? []);
    expect(pipes.some((p: unknown) => p === ParseUUIDPipe || p instanceof ParseUUIDPipe)).toBe(
      true,
    );
  }
});
