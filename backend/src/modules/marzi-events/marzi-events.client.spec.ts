/**
 * The HTTP edge to Marzi's events API.
 *
 * What would make these fail: a resident whose Marzi token has lapsed seeing
 * an error instead of the public list; a booking sent with a body Marzi
 * refuses (it accepts source APP or WEBSITE only, and one seat); Marzi's two
 * error shapes ({error_code} and {error:{code}}) losing their code, so the
 * service can no longer tell "already booked" from "not found".
 */
import { of, throwError } from 'rxjs';

import { MarziApiError, MarziEventsClient } from './marzi-events.client';

const BASE = 'https://prod.marzitech.in';

function axiosError(status: number, data: unknown) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    isAxiosError: true,
    response: { status, data },
  });
}

function makeClient(http: { get?: jest.Mock; post?: jest.Mock }, base = BASE) {
  const config = { get: (key: string) => (key === 'MARZI_AUTH_BASE_URL' ? base : undefined) };
  return new MarziEventsClient(http as any, config as any);
}

describe('listEvents', () => {
  it("asks for the resident's own view (with their booking state) when they have a Marzi token", async () => {
    const get = jest
      .fn()
      .mockReturnValue(of({ data: { events: [{ id: 'e1' }], pagination: { has_next: true } } }));
    const out = await makeClient({ get }).listEvents('tok', { page: 2, limit: 50, city: 'Mumbai' });

    expect(out).toEqual({ rows: [{ id: 'e1' }], hasNext: true });
    const [url, opts] = get.mock.calls[0];
    expect(url).toBe(`${BASE}/v1/events?filter_mode=OFFLINE&limit=50&page=2&city=Mumbai`);
    expect(opts.headers.Authorization).toBe('Bearer tok');
  });

  it('falls back to the public list when Marzi refuses the token', async () => {
    const get = jest
      .fn()
      .mockReturnValueOnce(throwError(() => axiosError(403, { message: 'Forbidden' })))
      .mockReturnValueOnce(of({ data: { events: [{ id: 'e1' }] } }));
    const out = await makeClient({ get }).listEvents('stale', { page: 1, limit: 50 });

    expect(out).toEqual({ rows: [{ id: 'e1' }], hasNext: false });
    const [url, opts] = get.mock.calls[1];
    expect(url).toBe(`${BASE}/v1/public/events?filter_mode=OFFLINE&limit=50&page=1`);
    expect(opts.headers.Authorization).toBeUndefined();
  });

  it('uses the public list when there is no token, and reads its older envelope', async () => {
    const get = jest.fn().mockReturnValue(of({ data: { data: { results: [{ id: 'e2' }] } } }));
    const out = await makeClient({ get }).listEvents(null, { page: 1, limit: 50 });
    expect(out.rows).toEqual([{ id: 'e2' }]);
    expect(get.mock.calls[0][0]).toContain('/v1/public/events?');
  });
});

describe('getEvent', () => {
  it('returns the bare event row', async () => {
    const get = jest.fn().mockReturnValue(of({ data: { id: 'e1', title: 'Yoga' } }));
    await expect(makeClient({ get }).getEvent('tok', 'e1')).resolves.toEqual({
      id: 'e1',
      title: 'Yoga',
    });
    expect(get.mock.calls[0][0]).toBe(`${BASE}/v1/events/e1`);
  });

  it('retries without the token when Marzi refuses it', async () => {
    const get = jest
      .fn()
      .mockReturnValueOnce(throwError(() => axiosError(401, { message: 'Unauthorized' })))
      .mockReturnValueOnce(of({ data: { id: 'e1' } }));
    await expect(makeClient({ get }).getEvent('stale', 'e1')).resolves.toEqual({ id: 'e1' });
    expect(get.mock.calls[1][1].headers.Authorization).toBeUndefined();
  });

  it("keeps Marzi's not-found code", async () => {
    const get = jest
      .fn()
      .mockReturnValue(
        throwError(() => axiosError(404, { error_code: 'EVENT_NOT_FOUND', message: 'Not found' })),
      );
    await expect(makeClient({ get }).getEvent(null, 'e1')).rejects.toMatchObject({
      status: 404,
      code: 'EVENT_NOT_FOUND',
    });
  });
});

describe('book', () => {
  it('books one seat as an app booking, with the resident’s token', async () => {
    const post = jest
      .fn()
      .mockReturnValue(of({ data: { confirmation_number: 'SCM-1', status: 'CONFIRMED' } }));
    await expect(makeClient({ post }).book('tok', 'e1')).resolves.toEqual({
      confirmation_number: 'SCM-1',
      status: 'CONFIRMED',
    });
    const [url, body, opts] = post.mock.calls[0];
    expect(url).toBe(`${BASE}/v1/events/e1/bookings`);
    expect(body).toEqual({ seats_booked: 1, source: 'APP' });
    expect(opts.headers.Authorization).toBe('Bearer tok');
  });

  it("keeps the code from Marzi's other error shape", async () => {
    const post = jest
      .fn()
      .mockReturnValue(
        throwError(() =>
          axiosError(409, { error: { code: 'INVALID_REQUEST', message: 'Already booked' } }),
        ),
      );
    const err = await makeClient({ post })
      .book('tok', 'e1')
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MarziApiError);
    expect(err).toMatchObject({ status: 409, code: 'INVALID_REQUEST', message: 'Already booked' });
  });
});

describe('when Marzi cannot be reached', () => {
  it('is a 503 MARZI_UNREACHABLE, never a crash', async () => {
    const get = jest.fn().mockReturnValue(throwError(() => new Error('socket hang up')));
    await expect(makeClient({ get }).getEvent(null, 'e1')).rejects.toMatchObject({
      status: 503,
      code: 'MARZI_UNREACHABLE',
    });
  });

  it('is a 503 MARZI_NOT_CONFIGURED without a base URL', async () => {
    const get = jest.fn();
    await expect(makeClient({ get }, '').getEvent(null, 'e1')).rejects.toMatchObject({
      status: 503,
      code: 'MARZI_NOT_CONFIGURED',
    });
    expect(get).not.toHaveBeenCalled();
  });
});
