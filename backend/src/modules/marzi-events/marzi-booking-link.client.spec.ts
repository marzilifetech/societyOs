/**
 * The signed "already signed in" link to a Marzi event's register page.
 *
 * Marzi's WhatsApp channel mints these for its bot: a one-time link that signs
 * the holder of a phone number in on marzi.life and lands them on the page in
 * `redirect`. The resident app uses the same link so a resident paying for a
 * Marzi event does not type their number and an OTP a second time.
 *
 * What would make these fail: the channel key not sent (Marzi refuses); the
 * phone in any shape but 91XXXXXXXXXX (Marzi signs in a different, empty
 * account); a redirect to anywhere but the event's register page; a link on a
 * host other than the Marzi website being handed to the app; the link — a
 * sign-in credential — reaching the logs.
 */
import { Logger } from '@nestjs/common';
import { of, throwError } from 'rxjs';

import { MarziBookingLinkClient } from './marzi-booking-link.client';
import { MarziApiError } from './marzi-events.client';

const BASE = 'https://prod.marzitech.in';
const SITE = 'https://marzi.life';
const KEY = 'test-channel-key';
const EVENT = '3f1c2a9e-5b7d-4c1e-9a2b-7d6e5f4a3b2c';
const SIGNED = `${SITE}/login/whatsapp#code=one-time-secret`;

function axiosError(status: number, data: unknown) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    isAxiosError: true,
    response: { status, data },
  });
}

function makeClient(
  post: jest.Mock,
  env: Partial<
    Record<'MARZI_AUTH_BASE_URL' | 'MARZI_CHANNEL_KEY' | 'MARZI_WEBSITE_URL', string>
  > = {},
) {
  const values: Record<string, string | undefined> = {
    MARZI_AUTH_BASE_URL: BASE,
    MARZI_CHANNEL_KEY: KEY,
    MARZI_WEBSITE_URL: SITE,
    ...env,
  };
  const config = { get: (key: string) => values[key] };
  return new MarziBookingLinkClient({ post } as any, config as any);
}

const minted = () =>
  of({
    data: {
      url: SIGNED,
      expires_at: '2026-12-13T10:10:00Z',
      redirect: `/events/${EVENT}/register`,
      account_exists: true,
    },
  });

async function refusal(promise: Promise<unknown>): Promise<MarziApiError> {
  try {
    await promise;
  } catch (err) {
    return err as MarziApiError;
  }
  throw new Error('expected a refusal');
}

describe('MarziBookingLinkClient.mint', () => {
  it('sends the channel key header', async () => {
    const post = jest.fn().mockReturnValue(minted());
    await makeClient(post).mint('9876543210', EVENT);

    const [url, , opts] = post.mock.calls[0];
    expect(url).toBe(`${BASE}/v1/channels/whatsapp/login-links`);
    expect(opts.headers['x-channel-key']).toBe(KEY);
    expect(opts.timeout).toBeLessThanOrEqual(5000);
  });

  it.each(['9876543210', '+91 98765 43210', '09876543210', '+919876543210'])(
    'formats %s as 919876543210',
    async (phone) => {
      const post = jest.fn().mockReturnValue(minted());
      await makeClient(post).mint(phone, EVENT);
      expect(post.mock.calls[0][1].phone).toBe('919876543210');
    },
  );

  it('redirects to /events/<id>/register', async () => {
    const post = jest.fn().mockReturnValue(minted());
    const out = await makeClient(post).mint('9876543210', EVENT);

    expect(post.mock.calls[0][1].redirect).toBe(`/events/${EVENT}/register`);
    expect(out).toEqual({ url: SIGNED, expiresAt: '2026-12-13T10:10:00Z' });
  });

  it.each(['a/b', '../admin', '12345678901', ''])(
    'rejects the event id %p before calling out',
    async (id) => {
      const post = jest.fn().mockReturnValue(minted());
      const err = await refusal(makeClient(post).mint('9876543210', id));
      expect(err.status).toBe(400);
      expect(post).not.toHaveBeenCalled();
    },
  );

  it('rejects a phone that is not an Indian mobile before calling out', async () => {
    const post = jest.fn().mockReturnValue(minted());
    const err = await refusal(makeClient(post).mint('12345', EVENT));
    expect(err.status).toBe(400);
    expect(post).not.toHaveBeenCalled();
  });

  it('no key → 503 and no call', async () => {
    const post = jest.fn().mockReturnValue(minted());
    const err = await refusal(
      makeClient(post, { MARZI_CHANNEL_KEY: '' }).mint('9876543210', EVENT),
    );
    expect(err).toBeInstanceOf(MarziApiError);
    expect(err.status).toBe(503);
    expect(err.code).toBe('BOOKING_LINK_UNAVAILABLE');
    expect(post).not.toHaveBeenCalled();
  });

  it('upstream 429 → TOO_MANY_LINKS', async () => {
    const post = jest
      .fn()
      .mockReturnValue(throwError(() => axiosError(429, { error: { code: 'TOO_MANY_LINKS' } })));
    const err = await refusal(makeClient(post).mint('9876543210', EVENT));
    expect(err.status).toBe(429);
    expect(err.code).toBe('TOO_MANY_LINKS');
  });

  it('upstream 403 ACCOUNT_BLOCKED passes through', async () => {
    const post = jest
      .fn()
      .mockReturnValue(
        throwError(() =>
          axiosError(403, { error: { code: 'ACCOUNT_BLOCKED', message: 'Blocked' } }),
        ),
      );
    const err = await refusal(makeClient(post).mint('9876543210', EVENT));
    expect(err.status).toBe(403);
    expect(err.code).toBe('ACCOUNT_BLOCKED');
  });

  it('a refused key (401) or a Marzi outage → 503', async () => {
    for (const status of [401, 500, 502]) {
      const post = jest.fn().mockReturnValue(throwError(() => axiosError(status, {})));
      const err = await refusal(makeClient(post).mint('9876543210', EVENT));
      expect(err.status).toBe(503);
      expect(err.code).toBe('BOOKING_LINK_UNAVAILABLE');
    }
  });

  it('timeout → 503', async () => {
    const post = jest
      .fn()
      .mockReturnValue(
        throwError(() =>
          Object.assign(new Error('timeout of 5000ms exceeded'), { code: 'ECONNABORTED' }),
        ),
      );
    const err = await refusal(makeClient(post).mint('9876543210', EVENT));
    expect(err.status).toBe(503);
    expect(err.code).toBe('BOOKING_LINK_UNAVAILABLE');
  });

  it.each([
    'https://evil.example/login/whatsapp#code=x',
    'http://marzi.life/login/whatsapp#code=x',
    'https://marzi.life.evil.example/login/whatsapp#code=x',
    'https://marzi.life/somewhere-else#code=x',
    undefined,
  ])('a link %p that is not the Marzi sign-in page → 503', async (url) => {
    const post = jest.fn().mockReturnValue(of({ data: { url, expires_at: 'x' } }));
    const err = await refusal(makeClient(post).mint('9876543210', EVENT));
    expect(err.status).toBe(503);
    expect(err.code).toBe('BOOKING_LINK_UNAVAILABLE');
  });

  it('the signed url never reaches the logger', async () => {
    const spies = (['log', 'warn', 'error', 'debug', 'verbose'] as const).map((m) =>
      jest.spyOn(Logger.prototype, m).mockImplementation(() => undefined),
    );
    const post = jest.fn().mockReturnValueOnce(minted());
    await makeClient(post).mint('9876543210', EVENT);
    // and on a failure path that has the url in hand
    post.mockReturnValueOnce(
      of({ data: { url: 'https://evil.example/login/whatsapp#code=one-time-secret' } }),
    );
    await refusal(makeClient(post).mint('9876543210', EVENT));

    const logged = spies.flatMap((s) => s.mock.calls).map((c) => JSON.stringify(c));
    expect(logged.join('\n')).not.toContain('one-time-secret');
    expect(logged.join('\n')).not.toContain(KEY);
    spies.forEach((s) => s.mockRestore());
  });
});
