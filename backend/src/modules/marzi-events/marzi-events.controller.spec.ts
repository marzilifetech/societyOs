/**
 * The resident-facing routes. Each acts as the signed-in user (never an id
 * from the request), takes event ids only as UUIDs, and books without a body.
 *
 * What would make these fail: a route reachable without sign-in; a booking
 * made for someone other than the caller; a slug or junk id passed to Marzi.
 */
import { ParseUUIDPipe } from '@nestjs/common';
import { GUARDS_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';

import { MarziEventsController } from './marzi-events.controller';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

const user = { sub: 'user-1' } as any;

function setup() {
  const service = {
    list: jest.fn().mockResolvedValue({ events: [], page: 1, hasNext: false }),
    detail: jest.fn().mockResolvedValue({ id: 'e1' }),
    book: jest.fn().mockResolvedValue({ bookingRef: 'SCM-1', status: 'CONFIRMED' }),
    bookingLink: jest.fn(),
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

describe('booking-link', () => {
  it("mints for the caller's own id and phone, never a body", async () => {
    const { service, controller } = setup();
    service.bookingLink = jest
      .fn()
      .mockResolvedValue({ url: 'https://marzi.life/login/whatsapp#code=x', expiresAt: null });
    const caller = { sub: 'user-1', phone: '+919876543210', role: 'RESIDENT' } as any;

    await expect(controller.bookingLink(caller, 'e1')).resolves.toEqual({
      url: 'https://marzi.life/login/whatsapp#code=x',
      expiresAt: null,
    });
    expect(service.bookingLink).toHaveBeenCalledWith(
      { sub: 'user-1', phone: '+919876543210' },
      'e1',
    );
    // No @Body() — nothing from the request can choose whose link it is.
    const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, MarziEventsController, 'bookingLink');
    expect(Object.keys(args ?? {}).some((k) => k.startsWith(`${RouteParamtypes.BODY}:`))).toBe(
      false,
    );
  });

  it('takes the event id only as a UUID', () => {
    const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, MarziEventsController, 'bookingLink');
    const pipes = Object.values(args ?? {}).flatMap((a: any) => a.pipes ?? []);
    expect(pipes.some((p: unknown) => p === ParseUUIDPipe || p instanceof ParseUUIDPipe)).toBe(
      true,
    );
  });

  it('is throttled to 10 a minute per caller', () => {
    const handler = MarziEventsController.prototype.bookingLink;
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(10);
    expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(60_000);
  });
});
